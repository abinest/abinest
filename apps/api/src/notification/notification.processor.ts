import { notificationJobSchema } from "@abinest/contracts";
import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import { type Job } from "bullmq";

import { DeliveryRunner } from "./delivery-runner";
import { NOTIFICATIONS_QUEUE } from "./notification.constants";

/** BullMQ worker: validates the job payload and hands it to the shared `DeliveryRunner`. */
@Injectable()
@Processor(NOTIFICATIONS_QUEUE)
export class NotificationProcessor extends WorkerHost {
  constructor(private readonly runner: DeliveryRunner) {
    super();
  }

  async process(job: Job): Promise<void> {
    await this.runner.run(notificationJobSchema.parse(job.data));
  }
}
