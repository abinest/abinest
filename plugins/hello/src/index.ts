import { createHelloPrisma } from "./db.js";
import { createHelloPlugin } from "./plugin.js";

export { createHelloPrisma } from "./db.js";
export { createHelloPlugin, type HelloCallRecord } from "./plugin.js";

export default createHelloPlugin(createHelloPrisma);
