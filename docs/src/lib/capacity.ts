/** Default of the pg pool, which the app does not change. */
export const POOL = 10;
/** Advice in the README of the app. */
export const MIN_GRACE = 120;

export type Input = {
  instances: number;
  maxConnections: number;
  otherConnections: number;
  ticketHolders: number;
  secondsPerMail: number;
  preStop: number;
};

export function plan(input: Input) {
  const free = Math.max(0, input.maxConnections - input.otherConnections);
  const normal = input.instances * POOL;
  // During a rolling update every old instance can still be finishing while every new one already runs.
  const update = normal * 2;
  const mails = Math.ceil(input.ticketHolders * input.secondsPerMail);
  return {
    free,
    normal,
    update,
    fits: update <= free,
    mostInstances: Math.floor(free / (POOL * 2)),
    mails,
    grace: Math.max(MIN_GRACE, input.preStop + mails + 30),
  };
}
