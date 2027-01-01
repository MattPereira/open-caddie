export {
  fullestDay,
  groupIntoWeekends,
  headcount,
  isWeekendDay,
  monthsOf,
  upcomingWeekendDays,
} from "./lib/days";
export { planFirstEmails, type EmailPlan } from "./lib/email-plan";
/** @internal Unit tests check the email's wording through it. */
export { availabilityEmail } from "./lib/email-text";
