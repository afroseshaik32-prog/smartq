async function send(path, body) {
  const res = await fetch("http://localhost:5000/api/auth/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  console.log(path, await res.json());
}

async function run() {
  await send("register", { name: "Test", phone: "9999999999", password: "test123" });
  await send("login", { phone: "9999999999", password: "test123" });
}
run();