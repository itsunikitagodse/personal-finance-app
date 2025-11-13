import "./Dashboard.scss";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth";
import { apiFetch } from "../api";
import { Line, Doughnut } from "react-chartjs-2";
import {
  Chart,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ArcElement,
  Tooltip,
  Legend,
  TimeScale,
} from "chart.js";

Chart.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ArcElement,
  Tooltip,
  Legend,
  TimeScale
);

type Expense = {
  userId: string;
  sk: string;
  amount: number;
  category: string;
  note: string;
  createdAt: string;
};

type Settings = {
  monthlyLimit?: number;
  alertsEnabled?: boolean;
  snsEmail?: string;
};

export default function Dashboard() {
  const { logout } = useAuth();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [from, setFrom] = useState<string>(firstOfMonth());
  const [to, setTo] = useState<string>(today());
  const [category, setCategory] = useState<string>("");
  const [settings, setSettings] = useState<Settings>({});
  const [warn, setWarn] = useState<any>(null);

  // modal edit state
  const [editing, setEditing] = useState<Expense | null>(null);
  const [saving, setSaving] = useState(false);

const load = async () => {
  try {
    const qs = new URLSearchParams({
      from,
      to,
      ...(category ? { category } : {}),
    }).toString();

    const data = (await apiFetch(`/expenses?${qs}`, {})) as { items: Expense[] };

    // ✅ Deduplicate and sort by date
    const unique = Array.from(
      new Map((data.items || []).map((x: Expense) => [x.sk, x])).values()
    ).sort((a, b) => b.sk.localeCompare(a.sk));

    setExpenses(unique);

    const s = (await apiFetch(`/settings`, {})) as Settings;
    setSettings(s);
  } catch (err) {
    console.error("Load error:", err);
  }
};

  useEffect(() => {
    load();
  }, [from, to, category]);

  const total = useMemo(() => expenses.reduce((s, e) => s + Number(e.amount || 0), 0), [expenses]);

  const byDay = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of expenses) {
      const d = e.sk.split("#")[0];
      map[d] = (map[d] || 0) + Number(e.amount || 0);
    }
    const labels = Object.keys(map).sort();
    return { labels, data: labels.map((l) => map[l]) };
  }, [expenses]);

  const byCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of expenses) {
      map[e.category] = (map[e.category] || 0) + Number(e.amount || 0);
    }
    const labels = Object.keys(map).sort();
    return { labels, data: labels.map((l) => map[l]) };
  }, [expenses]);

  const addExpense = async (payload: Partial<Expense>) => {
    if (!payload.amount || isNaN(Number(payload.amount))) {
      alert("Please enter a valid amount.");
      return;
    }
    if (!payload.category?.trim()) {
      alert("Please enter a category.");
      return;
    }

    try {
      const res = await apiFetch(`/expenses`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setWarn(res.warn || null);
      await load(); // reload from backend
    } catch (err) {
      alert("❌ Failed to add expense");
      console.error(err);
    }
  };

  // ✅ PUT /expenses/{sk}
  const updateExpense = async (sk: string, payload: Partial<Expense>) => {
  const res = await apiFetch(`/expenses/${encodeURIComponent(sk)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  await load();
  return res;
};

// DELETE /expenses/{sk}
const delExpense = async (sk: string) => {
  if (!window.confirm("Delete this expense?")) return;
  const res = await apiFetch(`/expenses/${encodeURIComponent(sk)}`, {
    method: "DELETE",
  });
  await load();
  alert("Deleted");
  return res;
};


  const saveSettings = async (s: Settings) => {
    const saved = await apiFetch(`/settings`, {
      method: "PUT",
      body: JSON.stringify(s),
    });
    setSettings(saved);
    await load();
  };

  const handleSaveEdit = async () => {
    if (!editing) return;

    // validation
    if (!editing.amount || isNaN(editing.amount)) {
      alert("Please enter a valid amount.");
      return;
    }
    if (!editing.category.trim()) {
      alert("Category is required.");
      return;
    }

    setSaving(true);
    try {
      await updateExpense(editing.sk, {
        amount: editing.amount,
        category: editing.category,
        note: editing.note || "",
      });
      setEditing(null);
      alert("✅ Expense updated successfully");
    } catch (err) {
      alert("❌ Failed to update expense");
      console.error(err);
    } finally {
      setSaving(false);
    }
  };


  return (
    <div style={{ maxWidth: 1200, margin: "24px auto", padding: "0 16px" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2>💸 Personal Finance</h2>
        <button onClick={logout}>Logout</button>
      </header>

      <section
        style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 12, marginTop: 12 }}
      >
        <div>
          <label>From</label>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label>To</label>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div>
          <label>Category</label>
          <input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Optional filter"
          />
        </div>
        <div style={{ display: "flex", alignItems: "end" }}>
          <button onClick={load}>Refresh</button>
        </div>
      </section>

      {settings?.monthlyLimit ? (
        <div
          style={{
            marginTop: 8,
            padding: 12,
            borderRadius: 8,
            background: total >= 0.9 * settings.monthlyLimit! ? "#fff3cd" : "#e8f5e9",
          }}
        >
          <b>Monthly Total:</b> {total.toFixed(2)} / {settings.monthlyLimit}
          {warn?.near && <span style={{ marginLeft: 8 }}>⚠️ Near monthly limit!</span>}
          {warn?.over && <span style={{ marginLeft: 8 }}>🚨 Over monthly limit!</span>}
        </div>
      ) : (
        <div style={{ marginTop: 8, padding: 12, borderRadius: 8, background: "#eef" }}>
          Set a monthly limit to enable alerts.
        </div>
      )}

      <section style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 16, marginTop: 16 }}>
        <div style={{ padding: 12, border: "1px solid #eee", borderRadius: 12 }}>
          <h3>Spending over time</h3>
          <Line data={{ labels: byDay.labels, datasets: [{ label: "Spend", data: byDay.data }] }} />
        </div>
        <div style={{ padding: 12, border: "1px solid #eee", borderRadius: 12 }}>
          <h3>By category</h3>
          <Doughnut
            data={{ labels: byCategory.labels, datasets: [{ label: "Spend", data: byCategory.data }] }}
          />
        </div>
      </section>

      <section style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 16 }}>
        <ExpenseForm onSubmit={addExpense} />
        <SettingsForm settings={settings} onSave={saveSettings} />
      </section>

      <section style={{ marginTop: 24 }}>
        <h3>Expenses</h3>
        <table width="100%" cellPadding={8} style={{ borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th>Date</th>
              <th>Category</th>
              <th>Amount</th>
              <th>Note</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {expenses.map((e) => (
              <tr key={e.sk} style={{ borderTop: "1px solid #eee" }}>
                <td>{e.sk.split("#")[0]}</td>
                <td>{e.category}</td>
                <td>{Number(e.amount).toFixed(2)}</td>
                <td>{e.note}</td>
                <td>
                  <button className="edit-btn" onClick={() => setEditing(e)}>Edit</button>
                  <button className="delete-btn" onClick={() => delExpense(e.sk)}>Delete</button>
                </td>
              </tr>
            ))}
            {!expenses.length && (
              <tr>
                <td colSpan={5} align="center">
                  No expenses in range
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      {/* ---- Edit Modal ---- */}
      {editing && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.4)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div style={{ background: "#fff", padding: 20, borderRadius: 12, width: 400 }}>
            <h3>Edit Expense</h3>
            <div style={{ display: "grid", gap: 8 }}>
              <label>
                Amount
                <input
                  type="number"
                  value={editing.amount}
                  onChange={(e) => setEditing({ ...editing, amount: Number(e.target.value) })}
                />
              </label>
              <label>
                Category
                <input
                  type="text"
                  value={editing.category}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                />
              </label>
              <label>
                Note
                <input
                  type="text"
                  value={editing.note}
                  onChange={(e) => setEditing({ ...editing, note: e.target.value })}
                />
              </label>
            </div>
            <div style={{ marginTop: 12, textAlign: "right" }}>
              <button onClick={() => setEditing(null)} disabled={saving} style={{ marginRight: 8 }}>
                Cancel
              </button>
              <button onClick={handleSaveEdit} disabled={saving}>
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function firstOfMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function ExpenseForm({ onSubmit }: { onSubmit: (e: any) => any }) {
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");

  return (
    <div style={{ padding: 12, border: "1px solid #eee", borderRadius: 12 }}>
      <h3>Add expense</h3>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <input placeholder="Amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <input placeholder="Category" value={category} onChange={(e) => setCategory(e.target.value)} />
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <input placeholder="Note" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <button
        style={{ marginTop: 8 }}
        onClick={() => onSubmit({ amount: Number(amount), category, date, note })}
      >
        Add
      </button>
    </div>
  );
}

function SettingsForm({ settings, onSave }: { settings: any; onSave: (x: any) => any }) {
  const [monthlyLimit, setMonthlyLimit] = useState(settings.monthlyLimit || 0);
  const [snsEmail, setSnsEmail] = useState(settings.snsEmail || "");
  const [alertsEnabled, setAlertsEnabled] = useState(!!settings.alertsEnabled);

  useEffect(() => {
    setMonthlyLimit(settings.monthlyLimit || 0);
    setSnsEmail(settings.snsEmail || "");
    setAlertsEnabled(!!settings.alertsEnabled);
  }, [settings]);

  return (
    <div style={{ padding: 12, border: "1px solid #eee", borderRadius: 12 }}>
      <h3>Settings</h3>
      <p style={{ fontSize: 12, color: "#555" }}>
        Set your monthly spending limit and alert preferences.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <div>
          <label style={{ display: "block", fontWeight: 500 }}>Monthly limit ($)</label>
          <input
            type="number"
            placeholder="e.g. 5000"
            value={monthlyLimit}
            onChange={(e) => setMonthlyLimit(Number(e.target.value))}
          />
        </div>

        <div>
          <label style={{ display: "block", fontWeight: 500 }}>Alert email (SNS)</label>
          <input
            type="email"
            placeholder="you@example.com"
            value={snsEmail}
            onChange={(e) => setSnsEmail(e.target.value)}
          />
        </div>

        <label style={{ gridColumn: "span 2" }}>
          <input
            type="checkbox"
            checked={alertsEnabled}
            onChange={(e) => setAlertsEnabled(e.target.checked)}
          />{" "}
          Enable alerts
        </label>
      </div>

      <button
        style={{ marginTop: 8 }}
        onClick={() => onSave({ monthlyLimit, snsEmail, alertsEnabled })}
      >
        Save
      </button>
    </div>
  );
}
