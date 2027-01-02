// Complaint management and website content (uses api, card, $ from the main page)
const STATUSES = ["Submitted", "Under Review", "In Progress", "Waiting for Additional Information", "Resolved", "Rejected", "Closed"];
const filters = { page: 1 };

// Create an element; text is set safely
const make = (tag, props = {}, children = []) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};
const select = (name, options, value) =>
  make("select", { name }, options.map((o) => make("option", { value: o[0], textContent: o[1], selected: o[0] === value })));

async function complaints() {
  const data = await api("/complaints?" + new URLSearchParams(filters));
  $("list").textContent = "";
  $("list").append(make("div", { className: "tiles" }, Object.entries(data.stats).map(([label, n]) =>
    make("div", { className: "tile" }, [make("b", { textContent: n }), label]))));
  const form = make("form", {}, [
    make("input", { name: "q", placeholder: "ID, name, store or order", value: filters.q || "" }),
    select("role", [["", "All users"], ["customer", "Customers"], ["seller", "Sellers"]], filters.role),
    select("status", [["", "All statuses"], ...STATUSES.map((s) => [s, s])], filters.status),
    make("input", { name: "category", placeholder: "Exact category", value: filters.category || "" }),
    make("input", { name: "from", type: "date", value: filters.from || "" }),
    make("input", { name: "to", type: "date", value: filters.to || "" }),
    make("button", { textContent: "Filter" }),
  ]);
  form.onsubmit = (e) => {
    e.preventDefault();
    Object.assign(filters, Object.fromEntries(new FormData(form)), { page: 1 });
    complaints();
  };
  const rows = data.items.map((c) => {
    const view = make("button", { textContent: "Open", onclick: () => detail(c) });
    return make("tr", {}, [c.code, c.role, c.name, c.category, new Date(c.createdAt).toLocaleDateString()]
      .map((text) => make("td", { textContent: text || "-" }))
      .concat(make("td", {}, [make("span", { className: "badge", textContent: c.status })]), make("td", {}, [view])));
  });
  const head = make("tr", {}, ["ID", "Type", "Name", "Category", "Date", "Status", ""].map((t) => make("th", { textContent: t })));
  const turn = (step, label) => make("button", { textContent: label, disabled: step < 0 ? data.page <= 1 : data.page >= data.pages,
    onclick: () => { filters.page = data.page + step; complaints(); } });
  $("list").append(form, make("div", { className: "scroll" }, [make("table", {}, [head, ...rows])]),
    make("p", {}, [turn(-1, "Previous"), ` Page ${data.page} of ${data.pages} `, turn(1, "Next")]));
  if (!rows.length) card("No complaints match");
}

// Full details, history and the response form
function detail(c) {
  $("list").textContent = "";
  const lines = ["code", "status", "role", "name", "email", "phone", "storeName", "productName", "orderId", "customerInfo", "category", "subject", "description", "resolution"]
    .filter((k) => c[k]).map((k) => `${k}: ${c[k]}`);
  card(lines.join("\n") + "\n\nHistory:\n" +
    c.history.map((h) => `${new Date(h.at).toLocaleString()} ${h.by} (${h.status}): ${h.message}`).join("\n"),
    [["Back to list", complaints]], c.attachments);
  const form = make("form", {}, [
    select("status", STATUSES.map((s) => [s, s]), c.status),
    make("input", { name: "assignedTo", placeholder: "Assigned to", value: c.assignedTo || "" }),
    make("textarea", { name: "message", placeholder: "Response to the user (required)", required: true }),
    make("textarea", { name: "resolution", placeholder: "Resolution details", value: c.resolution || "" }),
    make("button", { textContent: "Send update" }),
  ]);
  form.onsubmit = async (e) => {
    e.preventDefault();
    await api("/complaints/" + c._id, "PUT", Object.fromEntries(new FormData(form)));
    complaints();
  };
  $("list").append(form);
}

async function website() {
  const { keys, data } = await api("/content");
  const form = make("form", {}, keys.map((key) => make("label", { textContent: key }, [
    make(["brandDescription", "aboutDescription", "mission", "vision", "goals", "address", "privacy", "terms", "returns", "shipping"].includes(key)
      ? "textarea" : "input", { name: key, value: data[key] || "" }),
  ])));
  form.append(make("button", { textContent: "Save website content" }));
  form.onsubmit = async (e) => {
    e.preventDefault();
    await api("/content", "PUT", Object.fromEntries(new FormData(form)));
  };
  $("list").append(form);
}

window.extraViews = { Complaints: complaints, Website: website };

// Payments: simulated figures only
async function payments() {
  const data = await api("/finance");
  $("list").textContent = "";
  const filter = {};
  const table = make("table");
  const matches = () => data.rows.filter((r) =>
    (!filter.status || r.status === filter.status) &&
    (!filter.from || r.date.slice(0, 10) >= filter.from) && (!filter.to || r.date.slice(0, 10) <= filter.to) &&
    (!filter.q || `${r.id} ${r.orders} ${r.customer} ${r.email} ${r.sellers}`.toLowerCase().includes(filter.q.toLowerCase())));
  const draw = () => {
    const head = make("tr", {}, ["Transaction", "Date", "Customer", "Seller", "Type", "Method", "Amount", "Status"].map((t) => make("th", { textContent: t })));
    table.replaceChildren(head, ...matches().map((r) => make("tr",
      { onclick: () => alert(Object.entries(r).map(([k, v]) => k + ": " + v).join("\n")) },
      [r.id, new Date(r.date).toLocaleDateString(), r.customer, r.sellers, r.type, r.method, "₹" + r.amount, r.status]
        .map((text) => make("td", { textContent: text })))));
  };
  const form = make("form", {}, [
    make("input", { name: "q", placeholder: "Transaction, order, customer or seller" }),
    select("status", [["", "All statuses"], ["success", "success"], ["pending", "pending"], ["failed", "failed"]]),
    make("input", { name: "from", type: "date" }), make("input", { name: "to", type: "date" }),
  ]);
  form.oninput = () => { Object.assign(filter, Object.fromEntries(new FormData(form))); draw(); };
  form.onsubmit = (e) => e.preventDefault();
  const download = () => {
    // Quote every cell and neutralise spreadsheet formulas
    const cell = (v) => '"' + String(v).replace(/^[=+@-]/, "'$&").replace(/"/g, '""') + '"';
    const keys = ["id", "date", "customer", "email", "sellers", "type", "method", "amount", "status", "orders"];
    const csv = [keys, ...matches().map((r) => keys.map((k) => r[k]))].map((row) => row.map(cell).join(",")).join("\n");
    make("a", { href: URL.createObjectURL(new Blob([csv], { type: "text/csv" })), download: "demo-transactions.csv" }).click();
  };
  const commission = async () => {
    const value = prompt("Commission percent for new deliveries", data.commissionPercent);
    if (value !== null) { await api("/commission", "PUT", { value }); payments(); }
  };
  $("list").append(
    make("p", { textContent: "DEMO figures: no real money is collected or paid." }),
    make("div", { className: "tiles" }, Object.entries(data.stats).map(([label, n]) => make("div", { className: "tile" }, [make("b", { textContent: n }), label]))),
    make("p", {}, [make("button", { textContent: `Commission: ${data.commissionPercent}%`, onclick: commission }), make("button", { textContent: "Download CSV", onclick: download })]),
    form, make("div", { className: "scroll" }, [table]));
  draw();
}
window.extraViews.Payments = payments;
