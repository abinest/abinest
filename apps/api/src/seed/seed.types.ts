/** One idempotent step in the startup seed sequence. */
export interface RuntimeSeed {
  readonly name: string;
  run(): Promise<void>;
}
