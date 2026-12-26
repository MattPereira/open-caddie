type TeeOption = {
  id: number;
  name: string;
  totalYards: number | null;
};

export type CourseOption = {
  handle: string;
  name: string;
  tees: TeeOption[];
};

export function teeLabel({ name, totalYards }: TeeOption) {
  return totalYards == null
    ? name
    : `${name}, ${totalYards.toLocaleString("en-US")} yds`;
}
