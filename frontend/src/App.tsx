import { useState, type FormEvent } from "react";

type Message = { role: "user" | "assistant"; text: string };

export default function App() {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);

  async function send(event: FormEvent) {
    event.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    setMessages((prev) => [...prev, { role: "user", text }]);
    setInput("");
    setLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const data = await response.json();
      const answer = response.ok ? data.answer : `Fehler: ${data.detail}`;
      setMessages((prev) => [...prev, { role: "assistant", text: answer }]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: `Verbindung fehlgeschlagen: ${String(error)}` },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="app">
      <h1>smile</h1>

      <div className="messages">
        {messages.map((message, index) => (
          <p key={index} className={message.role}>
            {message.text}
          </p>
        ))}
        {loading && <p className="assistant muted">smile denkt nach …</p>}
      </div>

      <form onSubmit={send}>
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Frag mich etwas, z. B. Welche Tickets sind offen?"
          autoFocus
        />
        <button type="submit" disabled={loading}>
          Senden
        </button>
      </form>
    </main>
  );
}