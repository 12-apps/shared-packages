// The web frame: the package's own provider, and the page MUI's reset paints.
import React from "react";
import CssBaseline from "@mui/material/CssBaseline/index.js";
import * as monaco from "monaco-editor";

import { configureCodeEditor } from "@tree/components/form/CodeEditor/CodeEditor.monaco";
import { UiProvider } from "@tree/provider/UiProvider";

// No worker: the editor falls back to the page's own thread, and only its colours are read.
configureCodeEditor({ monaco, getWorker: () => new Worker("data:text/javascript,") });

export const Frame = ({ theme, children }) => (
  <UiProvider theme={theme}>
    <CssBaseline />
    {children}
  </UiProvider>
);
