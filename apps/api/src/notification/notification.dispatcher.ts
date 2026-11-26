import { ErrorCode, type NotificationJob } from "@abinest/contracts";
import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger, Optional } from "@nestjs/common";
import { type Queue } from "bullmq";

import { AppException } from "../common/errors/app.exception";

import { DeliveryRunner } from "./delivery-runner";
import {
  NOTIFICATION_JOB_ATTEMPTS,
  NOTIFICATION_JOB_BACKOFF_MS,
  NOTIFICATIONS_QUEUE,
} from "./notification.constants";

/**
 * Hands stored deliveries to whatever can run them: the BullMQ queue when `REDIS_URL` wired
 * one, otherwise this process, once and without retries.
 */
@Injectable()
export class NotificationDispatcher {
  private readonly logger = new Logger(NotificationDispatcher.name);

  constructor(
    private readonly runner: DeliveryRunner,
    @Optional() @InjectQueue(NOTIFICATIONS_QUEUE) private readonly queue?: Queue,
  ) {}

  /**
   * With a queue, resolves once every job is accepted and throws `NOTIFICATION_QUEUE_FAILED`
   * otherwise. Without one, resolves right away and never throws.
   */
  async dispatch(jobs: NotificationJob[]): Promise<void> {
    if (this.queue) {
      await this.enqueue(this.queue, jobs);
      return;
    }
    void this.runInProcess(jobs);
  }

  private async enqueue(queue: Queue, jobs: NotificationJob[]): Promise<void> {
    try {
      await Promise.all(
        jobs.map((job) =>
          queue.add(`deliver:${job.channel}`, job, {
            attempts: NOTIFICATION_JOB_ATTEMPTS,
            backoff: { type: "exponential", delay: NOTIFICATION_JOB_BACKOFF_MS },
            removeOnComplete: true,
            removeOnFail: false,
          }),
        ),
      );
    } catch (error) {
      this.logger.error(
        `Failed to enqueue notification jobs for ${jobs[0]?.notificationId ?? "unknown"}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new AppException(ErrorCode.NOTIFICATION_QUEUE_FAILED, {
        detail: "Failed to enqueue notification delivery",
        cause: error,
      });
    }
  }

  /** In order, so the in-app delivery is recorded before a slow email starts. */
  private async runInProcess(jobs: NotificationJob[]): Promise<void> {
    for (const job of jobs) {
      try {
        await this.runner.run(job);
      } catch (error) {
        const reason = error instanceof Error ? error.message : "unknown error";
        this.logger.warn(
          `In-process delivery ${job.deliveryId} (${job.channel}) failed: ${reason}`,
        );
      }
    }
  }
}
