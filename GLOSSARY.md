# Open Caddie

Open Caddie records golf courses, rounds, matches, tournaments, and club standings.

## Language

### People

**Player**:
A person known to Open Caddie, whether or not they have ever signed in. They play Rounds, belong to Clubs, and carry a Player Index in each Club.
_Avoid_: User (outside sign-in), golfer, member (for the person itself)

**User**:
A Player's sign-in identity. Used only when talking about signing in.
_Avoid_: User as a synonym for Player, account (for the person itself)

**Platform Admin**:
A Player permitted to manage anything in Open Caddie, not tied to any Club.
_Avoid_: Admin (alone), site admin, superuser

### Courses

**Course**:
An 18-hole golf course, shared across all Clubs, with a par and a Stroke Index for each hole. The Player who created it can edit it until another Player has a Round on it; after that, only Platform Admins can.

**Stroke Index**:
A hole's difficulty rank on its Course, from 1 (hardest) to 18. Handicap strokes go to holes in Stroke Index order, wrapping round for a second stroke past 18.
_Avoid_: hole handicap

**Tee**:
One set of tee boxes on a Course, with its own rating, slope and hole yardages.
_Avoid_: tee box (for the whole set)

**Course Record**:
A Course's best result in one category: lowest gross strokes, fewest putts, or closest Greenie on each par 3.
_Avoid_: Leaderboard

**Scorecard Import**:
One attempt to read a scorecard photo into a Course's holes and tees, or into a Round's scores, and the record of what was read.
_Avoid_: Scorecard upload

### Rounds

**Event**:
A Tournament or a Match: it fixes the course, date and starting Tee of the Rounds played in it.
_Avoid_: game, outing

**Round**:
One Player's play of one Course from one Tee on one date, always within an Event.

**Complete Round**:
A Round with strokes recorded on all 18 holes. Only Complete Rounds count toward Player Indexes, Tournament Ranking and Tournament Skins.

**Greenie**:
A closest-to-the-pin result on a par 3, recorded as the distance from the hole.
_Avoid_: Closie, CTP

**Scorer**:
Someone permitted to enter a Round's per-hole scores and Greenies.
_Avoid_: peer scorer, scorekeeper

### Clubs

**Club**:
A golf group whose Club Members and Guests play its Tournaments, grouped into its Seasons.

**Club Member**:
A Player a Platform Admin has made a member of a Club. Playing the Club's Tournaments doesn't make a Player a Club Member.
_Avoid_: Club Player, Club Membership, member (alone)

**Guest**:
A Player in a Club's Tournament who isn't one of its Club Members. A Guest can play Tournament Skins and appears in the Tournament Ranking, but earns no Standings points.
_Avoid_: visitor, non-member

**Season**:
A numbered, Club-owned collection of Tournaments feeding one Standings table, with no calendar meaning. The highest-numbered is the Club's Current Season; the rest are Past Seasons.
_Avoid_: Tournament group, date range, Archived Season

**Point Rules**:
A Club's setting for how many Standings points each result earns.
_Avoid_: scoring rules, points config

**Standings**:
A Season's points table, built from its Tournaments' results. Only current Club Members appear, and positions are counted among them alone.

**Counted Round**:
One of a Player's highest-scoring Tournament Rounds in a Season, up to the limit their Club sets, or all of them if it sets none. Only Counted Rounds add to the Player's Standings total.
_Avoid_: best rounds, scoring rounds

### Tournaments

**Tournament**:
A Club-owned Event belonging to exactly one Season.

**Pairing**:
A set of up to four Rounds within one Tournament whose Players play together.
_Avoid_: Tournament group (already a rejected synonym for Season), foursome (a Pairing may hold fewer than four)

**Tournament Ranking**:
The final order of a Tournament's Complete Rounds, by net strokes or by putts, that its Standings points follow.

**Tournament Leaderboard**:
The live order of a Tournament's Rounds during play, by Net to Par, including Rounds not yet complete. Once every Round is complete, it matches the Tournament Ranking by net strokes.
_Avoid_: Tournament Ranking (for the live view)

**Tournament Skins**:
A Tournament's per-hole game across the Complete Rounds of its Players who play skins, in which tied holes are dead, with no carry-over. Every Player plays unless a Platform Admin takes them out for that Tournament.
_Avoid_: Skins (alone), Field Skins

**Skins Strokes**:
The strokes a Player receives in Tournament Skins: half their Playing Handicap, rounded down, at most one on any hole.
_Avoid_: Match Allowance (for Tournament Skins)

### Availability

**Availability**:
A Player's answer for one day with one Club: can play, or can't play. It isn't a promise to play, and a Player who hasn't answered for a day has no Availability for it.
_Avoid_: RSVP, signup, vote

**Availability Request**:
A Club asking its Club Members and past Guests for their Availability on a list of days. A day can be in more than one Availability Request, but a Player has only one Availability for it.
_Avoid_: poll, survey

### Matches

**Match**:
An Event created by one Player, holding the Rounds of its Players in one format: Singles, Three-Ball or Four-Ball.
_Avoid_: Head-to-Head (for Singles)

**Match Team**:
One of the two Sides in a Four-Ball Match.
_Avoid_: pair

**Match Play**:
A per-hole game in which the Side with the unique lowest net score wins the hole.

**Match Play Contest**:
One Match Play between two Sides of a Match. Three-Ball has three, one per pair of Players; other formats have one.
_Avoid_: Head-to-Head

**Side**:
One of the two parties in a Match Play Contest: a single Player, or a Match Team in Four-Ball.
_Avoid_: team (for a single Player), contestant, opponent

**Match Allowance**:
The strokes a Player receives in Match Play or Match Skins: a share of the gap between their Playing Handicap and the lowest among the Players they are compared with, given by Stroke Index.
_Avoid_: Skins Strokes (for a Match)

**Match Skins**:
A Match's per-hole game in which tied holes carry their skins forward to the next unique low net score.
_Avoid_: Skins (alone)

### Handicap

**Score Differential**:
A single round's score adjusted for course difficulty. The raw input to a Player Index.

**Player Index**:
A Player's handicap index within one Club: the average of the best 2 Score Differentials from their last 4 Complete Tournament Rounds in that Club. A Player has none until they have 2 such Rounds, so they play their first two Tournament Rounds off scratch.
_Avoid_: handicap index, GHIN

**Player Index Override**:
A Player Index entered by hand on a Match Round in place of a computed one.
_Avoid_: handicap index override, playing handicap override

**Net to Par**:
A Round's strokes on the holes played so far, less the Playing Handicap strokes that fall on those holes, compared with their par. It lets Players with different handicaps and different holes played be ranked together. Strokes go to holes in Stroke Index order, any leftover fraction to the next hole, and a plus Player gives theirs back from the easiest hole up.
_Avoid_: live net, projected net

**Course Handicap**:
A Player Index scaled to one Course's slope.

**Playing Handicap**:
The strokes a Player receives in a Round, set by its Event: from the Player Index in a Tournament, or from the Player Index Override in a Match.
_Avoid_: tournament handicap
