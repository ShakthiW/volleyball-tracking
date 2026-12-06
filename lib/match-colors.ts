/** Jersey colours for the two teams on the dark match screens: never identical, never the court's own blue. */
export function matchColors(homeColor: string | null, awayColor: string | null) {
  let home = homeColor ?? "#0d1b33";
  let away = awayColor ?? "#d7263d";
  if (home.toLowerCase() === away.toLowerCase()) away = home.toLowerCase() === "#d7263d" ? "#0d1b33" : "#d7263d";
  if (home.toLowerCase() === "#1c4fa3") home = "#0d1b33"; // free-zone blue would hide the tokens
  if (away.toLowerCase() === "#1c4fa3") away = "#d7263d";
  return { home, away };
}
