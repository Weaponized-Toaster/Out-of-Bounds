// The desk in the Manila Room: folders of the M.E.G., the documents in them, and one folder that somebody else keeps adding to.
import { ActionFormData } from "@minecraft/server-ui";

const ICONS = "textures/ui/backrooms_"; // only seen if another addon replaces the screens
/** What a title starts with decides how the screen looks: see tools/desk.py, which draws them. It is not shown. */
export const LOOKS = { desk: "backrooms_desk:", folder: "backrooms_folder:", paper: "backrooms_paper:", note: "backrooms_note:" };

/** The names are also printed on the folders themselves: see LABELS in tools/logo.py. */
export const FOLDERS = [
  { name: "Level 0", about: "Survey documents on the structure, behavior and exits of Level 0.", papers: [
    ["Overview", "DESIGNATION: Level 0\nSURVIVAL DIFFICULTY: Class 1\nENTITIES: None confirmed\n\nLevel 0 is an interior space of unknown extent. It consists of interconnected rooms with yellow wallpaper, damp carpet and fluorescent lighting. No exterior, upper floor or boundary has been recorded.\n\nENTRY\nMost arrivals follow full enclosure in solid matter, commonly loose sand or gravel. A small number of subjects report no cause other than walking or a hard fall. The point of arrival is different on each entry.\n\nRECOMMENDATION\nNew arrivals should read this folder and the Hazards folder in full before leaving the Manila Room."],
    ["Shifting Walls", "SUBJECT: Rearrangement of walls and doorways\nSTATUS: Confirmed, cause unknown\n\nWalls and doorways in Level 0 change position while unobserved. No change has been witnessed directly. No subject has been found sealed in as a result.\n\nOBSERVED FREQUENCY\nBlackout Zones: constant\nPillar halls: frequent\nHalls and rooms: occasional\nOpen halls, arches, the Holes, Manila Rooms: none\n\nPROCEDURE\nDo not rely on a return route. Use arches as landmarks, as their position is fixed. Record the surroundings of each arch before moving on."],
    ["Acoustic Survey", "SUBJECT: Recurring sounds\nSTATUS: Ongoing\n\n1. CONTINUOUS HUM\nProduced by the lighting. Absent in Blackout Zones and Manila Rooms.\n\n2. RAPID TICKING, OVERHEAD\nPrecedes the flickering of a light fixture. The fixture recovers in all recorded cases.\n\n3. DULL IMPACT\nAlways located behind the listener, at some distance. Source not identified.\n\n4. FOOTSTEPS\nNo person has been located in any investigated case.\n\n5. PIANO, MUFFLED\nIndicates a Manila Room in the immediate area.\n\n6. OTHER MUSIC\nRefer to file 0-E."],
    ["Manila Room", "SUBJECT: Manila Room\nSTATUS: Secure\n\nA furnished room with wooden flooring, patterned wallpaper, one table, two chairs and a radio. It is not subject to structural shifting. No injury or hostile contact has been recorded inside.\n\nTHE RADIO\nThe device plays without a visible power source. It was present before the first M.E.G. survey. Removal has not been attempted.\n\nUSE\nThe room serves as a document station. Personnel are asked to return all files to their folders. Civilians may remain as long as they require."],
    ["Reported Exits", "SUBJECT: Departure from Level 0\nSTATUS: Unconfirmed\n\nStructural surfaces cannot be broken with any available tool. No marked exit exists.\n\nA limited number of accounts describe a successful departure. They agree on three points:\n1. Music was audible, and grew louder on approach.\n2. A section of wall appeared distorted for less than one second.\n3. The section offered no resistance when walked into.\n\nASSESSMENT\nThe accounts are consistent but cannot be verified. Subjects who leave do not return to be interviewed. Personnel who hear music outside a Manila Room are advised to locate its source."],
  ] },
  { name: "Hazards", about: "Assessed risks in Level 0, with recommended procedures.", papers: [
    ["Blackout Zones", "SUBJECT: Unlit areas\nRISK: Moderate\n\nAll lighting in these areas has failed. The carpet is saturated with a dark liquid of unknown composition. Laboratory analysis has not been possible.\n\nHAZARDS\nStructural shifting is constant. Visibility without equipment is close to zero. Loss of orientation should be expected within minutes.\n\nPROCEDURE\n1. Carry a light source and a replacement.\n2. Do not consume the liquid.\n3. Do not mark a route with torches. They will not remain.\n\nNOTE\nSupply crates occur here at about twice the usual rate. Entry for the purpose of resupply is permitted at the subject's own risk."],
    ["The Holes", "SUBJECT: Floor openings\nRISK: Low to moderate\n\nRectangular rooms in which the floor is interrupted by square openings, arranged in regular rows. Depth could not be determined. A weighted line of 200 meters did not reach the bottom.\n\nEFFECT ON SUBJECTS\nSubjects who fall lose consciousness. They wake elsewhere in Level 0, seated against a wall, with no memory of the interval. No lasting injury has been documented.\n\nPROCEDURE\nCross at walking pace. Keep to the center of the carpet between openings. Do not attempt a descent."],
    ["Isolation Effect", "SUBJECT: Separation of groups\nRISK: Psychological\n\nPersons who enter Level 0 together do not arrive together. Measured separation exceeds ten thousand meters, regardless of physical contact at the moment of entry.\n\nCOMMUNICATION\nWritten messages are delivered normally. Locating equipment stops working once two or more persons are present. Verbal descriptions of a position are of no practical use.\n\nADVISORY\nSubjects who have been alone for an extended time may hear footsteps nearby. These do not belong to other members of the group. Do not pursue them."],
    ["Material Loss", "SUBJECT: Removal of foreign objects\nRISK: Low\n\nMaterial placed in Level 0 disappears once the area is no longer observed. This includes walls, markers and torch trails.\n\nEXCEPTIONS\nThe following have remained in place in all tests:\n- Chests and barrels\n- Signs, item frames and lecterns\n- Beds and campfires\n\nASSESSMENT\nThe exceptions are limited to objects that hold belongings, hold writing or provide rest. Whether this distinction is deliberate is not known."],
  ] },
  { name: "Objects", about: "Descriptions and handling instructions for useful objects.", papers: [
    ["Almond Water", "DESIGNATION: Object 1\nCLASSIFICATION: Safe for consumption\nAVAILABILITY: Uncommon\n\nA plain metal bottle without a label. The contents resemble water and have a distinct smell of almonds.\n\nEFFECTS\nOne bottle provides nourishment comparable to a full meal. Minor injuries close within about five seconds.\n\nRETRIEVAL\nA bottle remains in place until it has been seen. After that, it disappears roughly two seconds after observation ends. It frequently reappears a short distance away.\n\nPROCEDURE\nMaintain eye contact during the approach. Observation may stop once the subject is directly beside the bottle."],
    ["Supply Crates", "CLASSIFICATION: Safe\nAVAILABILITY: Rare\n\nSmall wooden crates of unknown origin, found on the floor in most areas. No person has been observed placing one.\n\nTYPICAL CONTENTS\n- Food, torches and general supplies\n- Metals, tools and equipment\n- One item of notable value\n\nRETRIEVAL\nOnce seen, a crate disappears about five seconds after observation ends. Unlike Object 1, it does not reappear. The contents are lost with it.\n\nPROCEDURE\nApproach directly and without looking away. Opening destroys the crate, so clear space for the contents first."],
    ["Flashlight", "CLASSIFICATION: Standard equipment\nAVAILABILITY: Rare\n\nA handheld light with an effective range of about 18 meters. It illuminates only the area it is directed at.\n\nOPERATION\nUse the button to switch the light on or off. To replace the batteries, crouch and press the button with a spare set on hand. Any charge left in the old set is lost.\n\nBATTERY LIFE\nA new set provides ten minutes of light. Output becomes unstable during the final thirty seconds.\n\nSUPPLY\nUnits recovered from crates are partly used. Batteries are found only in crates and cannot be manufactured on site."],
  ] },
  { name: "Recovered Notes", about: "Writings recovered in Level 0. The authors have not been identified.", papers: [
    ["Torn Page", "RECOVERED: Hallway floor\nCONDITION: Lower half missing\n\nTRANSCRIPT\n\"Pick one direction and keep to it. Do not trust the way back: it changes when you stop looking.\"\n\nREMARKS\nConsistent with file 0-B. The author appears to have reached this conclusion alone."],
    ["Receipt", "RECOVERED: Beneath an arch\nCONDITION: Good\n\nTRANSCRIPT\n\"Arches stay where they are. If you have to rest, rest there.\"\n\nREMARKS\nWritten on the back of a grocery receipt. The store named on it could not be traced."],
    ["Damp Paper", "RECOVERED: Edge of a Blackout Zone\nCONDITION: Stained\n\nTRANSCRIPT\n\"Lights out? Follow the first glimmer. Mind the floor, it is wet. It is not water.\"\n\nREMARKS\nThe stain has not dried since recovery. Handle with gloves."],
    ["Shaky Writing", "RECOVERED: Near the Holes\nCONDITION: Good\n\nTRANSCRIPT\n\"I fell in. I woke up sitting against a wall. I have not been back to look for my shoe.\"\n\nREMARKS\nSupports the account in file 1-B. No shoe has been recovered."],
    ["Folded Note", "RECOVERED: Inside a barrel\nCONDITION: Folded twice\n\nTRANSCRIPT\n\"Do not leave things lying around out there. It notices. It moves the doors.\"\n\nREMARKS\nThe author attributes intent to the level. This office does not take a position on the matter."],
    ["Sheet Music", "RECOVERED: Hallway floor\nCONDITION: Creased\n\nTRANSCRIPT\n\"Heard a piano today where there was no radio. It got louder down one hallway. I was too scared to follow it. I think about that a lot.\"\n\nREMARKS\nWritten between the staves of an unfinished piece. Relevant to file 0-E."],
    ["Label", "RECOVERED: Open hall\nCONDITION: Adhesive intact\n\nTRANSCRIPT\n\"If you see a bottle, keep your eyes on it until it is in your hand. Same with the boxes.\"\n\nREMARKS\nObject 1 carries no label. The origin of this one is unclear."],
    ["Open Letter", "RECOVERED: Taped to this table\nCONDITION: Good\n\nTRANSCRIPT\n\"Hello to whoever comes next. You are not the only one. Leave something for them if you can.\"\n\nREMARKS\nNot removed, by decision of the survey team. This is a copy."],
  ] },
  { name: "unknown", about: "Not one of ours. We do not know who keeps adding to it.", unsigned: true, papers: [
    ["Note 1", "the place shifts all the time, nothing i can do about it"],
    ["Note 2", "these papers are helpful. sometimes. read them all!"],
    ["Note 3", "the level likes messing with you, keep your eye on loot and placed things"],
    ["Note 4", "there is a way out, somewhere"],
    ["Note 5", "mmm, almond water"],
    ["Note 6", "don't ask how the ceiling stays up in the wide open areas"],
    ["Note 7", "this room is safe, stay as long as you like"],
    ["Note 8", "where did those crates come from? eh, free stuff."],
    ["Note 9", "some places have their lights out, take some torches"],
    ["Note 10", "i wonder if anybody has found out what the liquid is in the carpet"],
    ["Note 11", "i should really fix these tables, they are rather sharp."],
  ] },
];
const RARE = "man, somebody should fill in those holes. i keep carrying people out of them. it gets annoying.";
const RARE_CHANCE = 1 / 200; // instead of the paper they opened, each time someone reads one of these

const letter = (n) => String.fromCharCode(65 + n);
/** @type {Set<string>} players who are at a desk, so a second click does not open a second menu */
const reading = new Set();

/** Shows one page, and returns the number of the button they chose. Nothing if they closed it. */
async function ask(player, form) {
  const { canceled, selection } = await form.show(player);
  return canceled || !player.isValid ? undefined : selection;
}

async function browse(player) {
  for (;;) {
    const desk = new ActionFormData().title(`${LOOKS.desk}M.E.G. Documents`).body("Property of the Major Explorer Group.\nPlease return all files after use.");
    for (const { name } of FOLDERS) desk.button(name, `${ICONS}folder`);
    const chosen = await ask(player, desk);
    if (chosen === undefined) return;
    player.playSound("item.book.page_turn");
    if (!(await open(player, chosen))) return;
  }
}

/** One folder. True if they put it back, false if they left the desk. */
async function open(player, n) {
  const { name, about, papers, unsigned } = FOLDERS[n];
  for (;;) {
    const folder = new ActionFormData().title(`${LOOKS.folder}${name}`).body(about);
    papers.forEach(([heading], k) => folder.button(unsigned ? heading : `${n}-${letter(k)}  ${heading}`, `${ICONS}paper`));
    folder.button("Close the folder", `${ICONS}folder`);
    let page = await ask(player, folder);
    if (page === undefined) return false;
    player.playSound("item.book.page_turn");
    if (page === papers.length) return true;
    for (;;) {
      const [heading, text] = papers[page], last = page === papers.length - 1;
      const paper = new ActionFormData()
        .title(unsigned ? `${LOOKS.note}${heading}` : `${LOOKS.paper}${n}-${letter(page)}  ${heading}`)
        .body(unsigned ? `\u00a7o${Math.random() < RARE_CHANCE ? RARE : text}\n\n- unknown` : text);
      if (!last) paper.button("Next page", `${ICONS}paper`);
      paper.button("Back to folder", `${ICONS}folder`);
      const next = await ask(player, paper);
      if (next === undefined) return false;
      player.playSound("item.book.page_turn");
      if (last || next === 1) break;
      page++;
    }
  }
}

/** Sits a player down at the desk. */
export async function readDesk(player) {
  if (reading.has(player.id)) return;
  reading.add(player.id);
  try {
    await browse(player);
  } catch (error) {
    if (player.isValid) console.error(`[Backrooms] desk: ${error}`); // whoever left the game has no use for it anymore
  } finally {
    reading.delete(player.id);
  }
}
