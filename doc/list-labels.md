# List labels left for later

The labels a list spells are in `stage.md`, under Lists. Two parts of the TeX behaviour are not in this stage.

## A reference to an item

An item has no id, and a reference has no form that would spell one item. A `\label` on an item and a `\ref` to it need both, and they need a decision about the text the reference shows. This stage does not add them.

## A mark that follows its parent

The enumitem key `label*` spells a nested item with the mark of the item that holds it. A template here does not read the parent item. A depth keeps the label the folder stores for that depth, unless the list stores one of its own.
