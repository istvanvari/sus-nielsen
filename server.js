const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/public/sample_data.csv", (req, res) => {
  res.sendFile(path.join(__dirname, "public/sample_data.csv"));
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
