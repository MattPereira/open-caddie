import { writeFileSync } from "node:fs";

import { brandIconSvg } from "@/app/brand-icon-svg";

const PATH = "src/app/icon.svg";

writeFileSync(PATH, brandIconSvg());
console.log(`Wrote ${PATH} from brand-icon-svg.ts.`);
