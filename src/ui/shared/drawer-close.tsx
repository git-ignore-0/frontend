// The close button of the drawers and sheets that Figma draws: as large as the header's icon
// buttons.
import { nfvTokens } from "../theme/tokens";
import { CloseIcon } from "./icons";

export function drawerCloseButton(label: string) {
  return {
    "aria-label": label,
    size: nfvTokens.control.compact,
    icon: <CloseIcon size={20} strokeWidth={2} />,
  };
}
