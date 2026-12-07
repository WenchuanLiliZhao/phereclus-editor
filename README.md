# Phereclus Editor

Phereclus Editor is the application for reading and writing a Phereclus workspace. A workspace is a folder of notebooks. A notebook is a directory of pages, and a page is stored as the document the editor accepts.

The design system lives in its own repository. This application does not import it.

## Scripts

`npm run app` starts the development build. It opens the workspace at `mk-library/phereclus-ws` and does not remember the page last read.

`npm run pack` builds the macOS application for Apple silicon. The archive is written under `release/`. A launch of that application remembers the last workspace, the tabs that were open and their order, the page last read, and the rows closed in each notebook.

The license is the MIT License, in `LICENSE`.
