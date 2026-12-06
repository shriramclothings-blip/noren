# 🚀 NOREN Shipment Portal - Quick Start Guide

## ✅ Prerequisites

- **Node.js 20.x or higher** - [Download Here](https://nodejs.org)
- **Backend deployed** at https://noren-iqk3.onrender.com ✅
- **Database configured** with 20 shipment tables ✅

---

## 🎯 Three Ways to Start

### Option 1: Shipment Portal Only (Recommended)

**Double-click:** `START.BAT` in root folder

This starts only the shipment portal at http://localhost:5174

**What it does:**
- ✅ Checks Node.js installation
- ✅ Installs dependencies (first run only)
- ✅ Creates .env file from template
- ✅ Starts development server on port 5174
- ✅ Connects to production backend

---

### Option 2: Shipment Portal with Auto-Browser

**Double-click:** `shipment-portal/START-PORTAL.BAT`

Same as Option 1, but automatically opens your browser after starting.

---

### Option 3: Complete System (All Services)

**Double-click:** `START-ALL.BAT` in root folder

This starts all three services:
1. **Backend** → http://localhost:5000
2. **Main Frontend** → http://localhost:5173
3. **Shipment Portal** → http://localhost:5174

Each opens in a separate command window.

---

## 📂 Project Structure

```
Noren BY DGE/
│
├── START.BAT                    ← Quick start shipment portal
├── START-ALL.BAT               ← Start all services
│
├── backend/                    ← Backend API (Port 5000)
│   ├── controllers/
│   │   ├── shipmentPortalController.js
│   │   ├── courierPortalController.js
│   │   ├── warehousePortalController.js
│   │   ├── returnsPortalController.js
│   │   └── reportsPortalController.js
│   ├── routes/
│   │   └── shipmentPortal.js
│   └── migrations/
│       └── 010_create_shipment_portal_tables.sql
│
├── frontend/                   ← Main Website (Port 5173)
│
└── shipment-portal/            ← Shipment Portal (Port 5174)
    ├── START-PORTAL.BAT       ← Quick start with browser
    ├── .env                   ← Configuration (auto-created)
    ├── src/                   ← React components
    └── package.json
```

---

## 🌐 URLs

### Production (Live)
- **Backend API:** https://noren-iqk3.onrender.com
- **Main Website:** https://www.norenfastion.shop
- **Shipment Portal:** http://localhost:5174 (local dev)

### Development (Local)
- **Backend:** http://localhost:5000
- **Frontend:** http://localhost:5173
- **Shipment Portal:** http://localhost:5174

---

## 🔧 Configuration

The portal is pre-configured to use production backend.

**Edit `shipment-portal/.env` to customize:**

```env
# Production Backend (Default)
VITE_API_BASE_URL=https://noren-iqk3.onrender.com

# Or use local backend for development
# VITE_API_BASE_URL=http://localhost:5000
```

---

## 📊 Available Features

Once the portal starts, you can access:

### 📈 Dashboard
- Real-time shipment statistics
- Courier performance metrics
- COD collection reports
- Delivery success rates

### 📦 Order Management
- View all orders
- Filter by status
- Search by order ID, customer
- Order details with tracking

### 🚚 Shipment Operations
- Create new shipments
- Track existing shipments
- Update shipment status
- Manage shipment items

### 🚛 Courier Management
- List active couriers (9 pre-seeded)
- Add new courier partners
- Configure courier services
- View courier performance

### 🏭 Warehouse Operations
- Warehouse dashboard
- Start/complete packing
- Create dispatch manifests
- Confirm pickups

### 🔄 Returns & RTO
- Customer return requests
- RTO (Return to Origin) tracking
- Return approval workflow
- Quality check and refunds

### 👥 Staff Management
- View warehouse staff
- Assign tasks
- Track performance

### 📊 Reports & Analytics
- Shipment reports by date
- Courier performance comparison
- COD collection reports
- Export to CSV

### 🔍 Search
- Global search across orders, shipments, returns
- Quick access to any record

---

## 🔐 Authentication

The portal uses JWT authentication from your main website.

**To access the portal:**
1. Login at https://www.norenfastion.shop
2. Your JWT token is automatically stored
3. Portal reads token from localStorage
4. All API requests are authenticated

**Admin roles supported:**
- `admin` - Full access
- `super_admin` - System-wide management
- `shipment_manager` - Shipment operations
- `warehouse_manager` - Warehouse operations
- `warehouse_staff` - Packing & dispatch

---

## 🐛 Troubleshooting

### Portal won't start
```
Error: Cannot find module...
```
**Solution:** Delete `node_modules` folder and run:
```bash
cd shipment-portal
npm install
```

### "Port 5174 is already in use"
**Solution:** Stop other Vite processes or change port in `vite.config.js`

### Backend API not responding
**Solution:** Check if backend is running:
```bash
curl https://noren-iqk3.onrender.com/api/health
```

### Authentication fails
**Solution:** 
1. Clear browser cache
2. Login again at main website
3. Refresh shipment portal

### Database errors
**Solution:** Backend automatically switches between DB1 and DB3 on failures

---

## 🔄 Updating the Portal

After pulling new code from Git:

```bash
cd shipment-portal
npm install          # Update dependencies
npm run dev         # Start development server
```

Or just double-click `START.BAT` - it checks for updates automatically.

---

## 📦 Building for Production

To create a production build:

```bash
cd shipment-portal
npm run build
```

Output: `shipment-portal/dist/` folder ready to deploy.

---

## 🎯 Quick Commands

| Command | What it does |
|---------|-------------|
| `START.BAT` | Start shipment portal only |
| `START-ALL.BAT` | Start all services |
| `shipment-portal/START-PORTAL.BAT` | Start portal + open browser |
| `npm run dev` | Start dev server (from shipment-portal folder) |
| `npm run build` | Build for production |
| `Ctrl+C` | Stop the server |

---

## 📞 Support

**Backend Status:** https://noren-iqk3.onrender.com/api/health

**API Documentation:** See `SHIPMENT_PORTAL_API_DOCS.md`

**Database Tables:** 20 tables (all prefixed with `src_`)

**Pre-seeded Data:** 9 courier partners ready to use

---

## ✅ Verification Checklist

After starting the portal:

- [ ] Browser opens at http://localhost:5174
- [ ] Dashboard loads without errors
- [ ] Can view courier list (9 couriers)
- [ ] Authentication works (can access protected routes)
- [ ] No console errors in browser DevTools

---

**You're all set! Double-click `START.BAT` to begin! 🚀**
