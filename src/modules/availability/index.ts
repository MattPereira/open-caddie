export {
  fullestDay,
  groupIntoWeekends,
  headcount,
  isWeekendDay,
  monthsOf,
  /** @internal The seed asks about the days the send page prefills. */
  upcomingWeekendDays,
} from "./lib/days";
/** @internal Unit tests check the email's wording through it. */
export { availabilityEmail } from "./lib/email-text";
