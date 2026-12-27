import { cleanUp } from "./clean-up";
import { announceNextChange, remindNextEvent } from "./event-news";
import { sendNextMail } from "./mail";

const MINUTE = 60_000;
const MAILS_AT_ONCE = 5; // as many as nodemailer opens connections

type Job = [job: () => Promise<boolean | void>, pause: number];

/** Every copy of the app runs all of these. A job that returns true may have more to do and runs again at once. */
const jobs: Job[] = [
  [announceNextChange, MINUTE],
  [remindNextEvent, MINUTE],
  ...Array<Job>(MAILS_AT_ONCE).fill([sendNextMail, 5_000]),
  [cleanUp, 24 * 60 * MINUTE],
];

/** Returns at once, and the timers do not keep a stopping server alive. */
export function startJobs() {
  for (const [job, pause] of jobs) {
    const run = async () => {
      try {
        while (await job());
      } catch (error) {
        console.error(`Job ${job.name} failed, trying again later`, error);
      }
      setTimeout(run, pause).unref();
    };
    void run();
  }
}
