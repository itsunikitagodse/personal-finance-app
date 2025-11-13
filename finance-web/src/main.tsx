import { configureAmplify } from "./amplifyConfig";
configureAmplify();  // must run before any AWS Amplify Auth import

import React from "react";
import ReactDOM from "react-dom/client";
import { AuthProvider } from "./auth";
import App from "./App";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </React.StrictMode>
);
