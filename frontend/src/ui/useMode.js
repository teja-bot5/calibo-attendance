// Layout mode by width (the responsive rules in DESIGN.md §5):
//   phone  < 600       stacked, dark pill tab bar, bottom sheets
//   hybrid 600–1023    72px icon rail, white page, centred modals
//   desk   ≥ 1024      the AppFrame (backdrop, dark frame, 108px rail, white panel)
// Prefer CSS breakpoints for styling; use this only when the structure changes (sheet vs modal, table vs cards).
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";

export function useMode() {
  const t = useTheme();
  const desk = useMediaQuery(t.breakpoints.up("lg"), { noSsr: true });
  const hybrid = useMediaQuery(t.breakpoints.up("sm"), { noSsr: true });
  return desk ? "desk" : hybrid ? "hybrid" : "phone";
}

export const usePhone = () => useMode() === "phone";
