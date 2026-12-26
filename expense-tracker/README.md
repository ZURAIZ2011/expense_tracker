# Personal Expense Tracker (PKR) — Full-Stack

A responsive Personal Expense Tracker built with **ES Module JavaScript**, **HTML5/CSS3**, **Chart.js**, **Node.js**, **Express.js**, **MongoDB**, and **Mongoose**.

## Folder Structure

```text
expense-tracker/
├── frontend/
│   ├── index.html              # Dashboard (KPIs, 3 charts, recent transactions)
│   ├── transactions.html       # History table, search, filters, edit/delete modals
│   ├── add-transaction.html    # Dedicated Expense & Income forms
│   ├── css/
│   │   ├── style.css           # Design system & layout styles
│   │   └── responsive.css      # Tablet & mobile responsive breakpoints
│   └── js/
│       ├── api.js              # Fetch API client, categories, formatters, shell helpers
│       ├── charts.js           # Chart.js bar, line, and doughnut visualizations
│       ├── dashboard.js        # Dashboard page controller
│       └── transactions.js     # Transactions list & Add Transaction controller
├── backend/
│   ├── config/db.js            # MongoDB connection via Mongoose
│   ├── models/Transaction.js   # Mongoose schema, validation & indexes
│   ├── controllers/transactionController.js
│   ├── routes/transactionRoutes.js
│   ├── middleware/errorMiddleware.js
│   ├── server.js               # Express entry point
│   └── package.json            # "type": "module"
├── .env                        # PORT, NODE_ENV, CORS_ORIGIN, MONGO_URI
├── .gitignore
└── README.md
```

## Setup & Run

### 1. Configure MongoDB
Update `expense-tracker/.env` with your MongoDB connection string:
- **Local MongoDB:** `MONGO_URI=mongodb://127.0.0.1:27017/expense_tracker`
- **MongoDB Atlas:** paste your `mongodb+srv://...` connection string

### 2. Start the Backend API
```powershell
cd expense-tracker\backend
npm install
npm run dev
```
Verify the server and database connection at `http://localhost:5000/api/health`.

### 3. Start the Frontend
ES modules must be served over HTTP (not opened directly via `file://`):
```powershell
cd expense-tracker\frontend
npx serve .
```
Or open `frontend/index.html` with **VS Code Live Server**.

## REST API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | API & MongoDB connection status |
| `POST` | `/api/transactions` | Create a transaction |
| `GET` | `/api/transactions` | Get all transactions (`?type=`, `?category=`, `?search=`) |
| `GET` | `/api/transactions/summary` | Aggregated income, expenses, balance, savings rate |
| `GET` | `/api/transactions/analytics` | Monthly totals & category-wise expense breakdown |
| `GET` | `/api/transactions/:id` | Get a single transaction |
| `PUT` | `/api/transactions/:id` | Update a transaction (with validation) |
| `DELETE` | `/api/transactions/:id` | Delete a transaction |

## Categories
`Food`, `Shopping`, `Transport`, `Education`, `Entertainment`, `Healthcare`, `Bills`, `Salary`, `Freelancing`, `Business`, `Other`
