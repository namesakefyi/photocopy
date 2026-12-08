import { Keyboard, MenuTrigger, Text } from "react-aria-components";
import { SHORTCUTS } from "../../core/shortcuts";
import { useEditor } from "../../hooks/editor/useEditor";
import { Button } from "../ui/Button";
import { Menu, MenuItem, MenuSeparator } from "../ui/Menu";
import { Popover } from "../ui/Popover";

export interface LayerMenuProps {
  className?: string;
}

export function LayerMenu({ className }: LayerMenuProps) {
  const editor = useEditor();
  return (
    <MenuTrigger>
      <Button variant="toolbar" className={className}>
        Layer
      </Button>
      <Popover placement="bottom start">
        <Menu aria-label="Layer">
          <MenuItem onAction={editor.openUpload}>Upload Image…</MenuItem>
          <MenuItem onAction={editor.openSearch}>Search for Images…</MenuItem>
          <MenuSeparator />
          <MenuItem textValue="Insert Text" onAction={editor.addText}>
            <Text slot="label">Insert Text</Text>
            <Keyboard>{SHORTCUTS.text}</Keyboard>
          </MenuItem>
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
