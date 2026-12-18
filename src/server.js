// Runs the app as a normal Node server: `npm start` → http://localhost:3000
import app from "./app.js";
import { config } from "./config.js";

const server = app.listen(config.port, () => {
  console.log(`✓ DocuChat running on http://localhost:${server.address().port}`);
});

export default server;
