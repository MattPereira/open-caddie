import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export function PlayerFace({
  player,
}: {
  player: { image: string | null; initials: string };
}) {
  return (
    <Avatar className="size-10">
      {player.image ? <AvatarImage src={player.image} alt="" /> : null}
      <AvatarFallback>{player.initials}</AvatarFallback>
    </Avatar>
  );
}
