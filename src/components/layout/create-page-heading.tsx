export function CreatePageHeading({ noun }: { noun: string }) {
  return (
    <h1 className="text-center text-2xl font-semibold tracking-normal">
      Create {noun}
    </h1>
  );
}
