---
name: "api-endpoint"
description: "Add a new API endpoint to the backend server."
---
# steps

1. Create a new route file in the backend server's routes directory, e.g., `routes/newEndpoint.js`.
2. Define the new API endpoint in the route file using Express.js syntax. For example:

```javascript
const express = require('express');
const router = express.Router();

router.get('/new-endpoint', (req, res) => {
  res.json({ message: 'Hello from the new API endpoint!' });
});

module.exports = router;
```
3. Import and use the new route in the main server file (e.g., `server.js` or `app.js`). For example:

```javascript
const express = require('express');
const app = express();
const newEndpointRoutes = require('./routes/newEndpoint');

app.use(newEndpointRoutes);
```
4. Test the new API endpoint using a tool like Postman or curl to ensure it responds correctly.
