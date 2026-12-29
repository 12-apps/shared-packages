import { Text } from "react-native";

import { describeSignOutGate } from "./sign-out-gate";

describeSignOutGate(({ children }) => <Text>{children}</Text>);
