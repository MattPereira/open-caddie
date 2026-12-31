export const VARIANTS = [
  { key: "D", name: "A email + C days" },
  { key: "A", name: "One list" },
  { key: "B", name: "One question at a time" },
  { key: "C", name: "Calendar" },
] as const;
export type VariantKey = (typeof VARIANTS)[number]["key"];

export const STEPS = ["email", "continue", "days", "results"] as const;
export type Step = (typeof STEPS)[number];

export const CLUB = "Contra Costa Golf Club";
export const ME = "Ron Becker";
export const SENDER = "Dana Whitfield";

export type Day = { id: string; weekday: string; date: number };
export const MONTH = "January";
export const DAYS: Day[] = [9, 10, 16, 17, 23, 24, 30, 31].map((date, i) => ({
  id: `2027-01-${String(date).padStart(2, "0")}`,
  weekday: i % 2 === 0 ? "Saturday" : "Sunday",
  date,
}));
export const WEEKENDS = [0, 2, 4, 6].map((i) => DAYS.slice(i, i + 2));

export const dayName = (day: Day) => `${day.weekday}, ${MONTH} ${day.date}`;
export const shortDayName = (day: Day) =>
  `${day.weekday.slice(0, 3)}, Jan ${day.date}`;

const ANSWERED: Record<string, string> = {
  "Dana Whitfield": "ynyynnyn",
  "Al Moreno": "nnyynnyy",
  "Bev Castillo": "ynynynyn",
  "Carl Jensen": "nnynnnyn",
  "Dee Okafor": "yyyynnyy",
  "Ed Tanaka": "nnynynnn",
  "Frank Russo": "ynynnnyn",
  "Gail Pruitt": "nnnnnnnn",
  "Hank Doyle": "nyyynnny",
  "Irene Sato": "ynynynyn",
  "Jim Callahan": "nnyynnyn",
  "Kay Lindqvist": "ynynnnnn",
  "Lou Ferrante": "nnynynyn",
  "Marge Dixon": "yynnnyyy",
  "Ned Alvarez": "nnynnnyn",
  "Otis Grant": "ynyynnyn",
  "Pam Reyes": "nnnnnnnn",
  "Quinn Hale": "nnynynnn",
};
export const NOT_ANSWERED = [
  "Rita Boyd",
  "Sam Ito",
  "Ted Novak",
  "Una Walsh",
  "Vic Marino",
  "Walt Greer",
  "Yolanda Cruz",
  "Art Simmons",
  "Betty Ng",
  "Chuck Avery",
  "Doris Klein",
  "Earl Banks",
  "Fay Morton",
  "Gus Petrakis",
];
export const MEMBER_COUNT =
  Object.keys(ANSWERED).length + NOT_ANSWERED.length + 1;

export type MyDays = string[] | null;

export function dayResults(myDays: MyDays) {
  return DAYS.map((day, i) => {
    const can: string[] = [];
    const cannot: string[] = [];
    if (myDays) (myDays.includes(day.id) ? can : cannot).push(ME);
    for (const [name, answers] of Object.entries(ANSWERED))
      (answers[i] === "y" ? can : cannot).push(name);
    return { day, can, cannot };
  });
}
export type DayResult = ReturnType<typeof dayResults>[number];

export const rankedDays = (myDays: MyDays) =>
  dayResults(myDays).sort((a, b) => b.can.length - a.can.length);

export const answeredCount = (myDays: MyDays) =>
  Object.keys(ANSWERED).length + (myDays ? 1 : 0);
export const notAnswered = (myDays: MyDays) =>
  myDays ? NOT_ANSWERED : [ME, ...NOT_ANSWERED];
