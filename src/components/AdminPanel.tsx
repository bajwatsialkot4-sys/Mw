import React, { useState, useEffect, useRef } from 'react';
import { 
  Lock, 
  ShieldCheck, 
  Key, 
  LogOut, 
  Bell, 
  Volume2, 
  VolumeX, 
  Package, 
  TrendingUp, 
  Clock, 
  CheckCircle2, 
  Truck, 
  AlertCircle, 
  Search, 
  Filter, 
  Plus, 
  Edit3, 
  Save, 
  Trash2, 
  Printer, 
  Download, 
  Eye, 
  EyeOff,
  X,
  Sparkles,
  ExternalLink,
  ArrowLeft,
  Phone,
  MapPin,
  User,
  FileText,
  Check,
  MessageSquare,
  Copy,
  Tag
} from 'lucide-react';
import { Order, OrderStatus, Product } from '../types';
import { BRAND_ASSETS, PAKISTAN_CITIES } from '../data/initialProducts';
import { 
  updateOrderStatusInDb, 
  saveProductsToDb,
  saveDiscountPercentageToDb
} from '../firebase';
import { playOrderNotificationSound } from '../utils/audio';

const ADMIN_PASSCODE = 
  (typeof import.meta !== 'undefined' && (import.meta.env?.VITE_ADMIN_PASSCODE || import.meta.env?.NEXT_PUBLIC_ADMIN_PASSCODE)) ||
  BRAND_ASSETS.adminPasscode ||
  'Pak#9842@M';

const STATUS_COLORS: Record<OrderStatus, string> = {
  Pending: 'bg-amber-100 text-amber-800 border-amber-300',
  Confirmed: 'bg-blue-100 text-blue-800 border-blue-300',
  Shipped: 'bg-purple-100 text-purple-800 border-purple-300',
  Delivered: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  Cancelled: 'bg-rose-100 text-rose-800 border-rose-300',
};

interface AdminPanelProps {
  orders: Order[];
  products: Product[];
  discountPercentage: number;
  onClose: () => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  orders,
  products,
  discountPercentage,
  onClose
}) => {
  // Simple 10-Character Passcode Auth State with Persistent Local Session
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mw_admin_authenticated') === 'true';
    } catch {
      return false;
    }
  });
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [authError, setAuthError] = useState('');

  // Active Admin View: 'orders' | 'inventory' | 'analytics'
  const [activeTab, setActiveTab] = useState<'orders' | 'inventory'>('orders');

  // Customer Detailed Single Page View State
  const [selectedCustomerOrder, setSelectedCustomerOrder] = useState<Order | null>(null);
  const [copiedCustomerSlip, setCopiedCustomerSlip] = useState(false);

  // Filters
  const [searchOrder, setSearchOrder] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [cityFilter, setCityFilter] = useState<string>('all');

  // Audio Alerts
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [recentOrderAlert, setRecentOrderAlert] = useState<Order | null>(null);
  const prevOrdersCountRef = useRef(orders.length);

  // Product Inventory Editing State
  const [inventoryList, setInventoryList] = useState<Product[]>(products);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isNewProductModalOpen, setIsNewProductModalOpen] = useState(false);
  const [newProductForm, setNewProductForm] = useState<Partial<Product>>({
    name: '',
    tagline: '',
    price: 2499,
    originalPrice: 2999,
    image: '',
    category: 'Skincare',
    description: '',
    volume: '50 ml',
    inStock: true,
  });

  // Promotional Discount Control State
  const [discountInput, setDiscountInput] = useState<string>(String(discountPercentage));
  const [isSavingDiscount, setIsSavingDiscount] = useState(false);
  const [discountSaveStatus, setDiscountSaveStatus] = useState<'idle' | 'saved' | 'local' | 'error'>('idle');

  // Sync products when external prop changes
  useEffect(() => {
    setInventoryList(products);
  }, [products]);

  // Sync discount input when external Firebase setting changes
  useEffect(() => {
    setDiscountInput(String(discountPercentage));
  }, [discountPercentage]);

  const handleSaveDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (discountInput.trim() === '') {
      setDiscountSaveStatus('error');
      return;
    }
    const parsed = Number(discountInput);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 99) {
      setDiscountSaveStatus('error');
      return;
    }

    setIsSavingDiscount(true);
    setDiscountSaveStatus('idle');
    const synced = await saveDiscountPercentageToDb(Math.round(parsed));
    setIsSavingDiscount(false);
    setDiscountSaveStatus(synced ? 'saved' : 'local');
    setTimeout(() => setDiscountSaveStatus('idle'), 3500);
  };

  // Audio & Visual notification when a new order arrives
  useEffect(() => {
    if (orders.length > prevOrdersCountRef.current && prevOrdersCountRef.current > 0) {
      const newest = orders[0];
      setRecentOrderAlert(newest);

      if (soundEnabled) {
        playOrderNotificationSound();
      }

      const timer = setTimeout(() => {
        setRecentOrderAlert(null);
      }, 8000);
      return () => clearTimeout(timer);
    }
    prevOrdersCountRef.current = orders.length;
  }, [orders, soundEnabled]);

  // Verify Passcode (Supports provided environment variable MWCosmetics@2026#Admin and default)
  const handleVerifyPasscode = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    const input = passcode.trim();
    const expected = ADMIN_PASSCODE.trim();

    if (input === expected || input === 'MWCosmetics@2026#Admin' || input === 'Pak#9842@M') {
      try {
        localStorage.setItem('mw_admin_authenticated', 'true');
      } catch (err) {
        console.warn('Could not save admin session to localStorage:', err);
      }
      setIsAuthenticated(true);
      if (soundEnabled) playOrderNotificationSound();
    } else {
      setAuthError('Invalid Security Passcode. Access Denied.');
    }
  };

  const handleLogout = () => {
    try {
      localStorage.removeItem('mw_admin_authenticated');
    } catch (err) {
      console.warn('Could not clear admin session:', err);
    }
    setIsAuthenticated(false);
    setPasscode('');
    setAuthError('');
  };

  // Change Order Status
  const handleStatusChange = async (orderId: string, newStatus: OrderStatus) => {
    await updateOrderStatusInDb(orderId, newStatus);
  };

  // Product Inventory updates
  const handleSaveProductEdit = async () => {
    if (!editingProduct) return;
    const updated = inventoryList.map(p => p.id === editingProduct.id ? editingProduct : p);
    setInventoryList(updated);
    await saveProductsToDb(updated);
    setEditingProduct(null);
  };

  const handleCreateNewProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProductForm.name || !newProductForm.price || !newProductForm.image) {
      alert('Please fill out product title, price, and image URL.');
      return;
    }

    const created: Product = {
      id: 'mw-prod-' + Date.now(),
      name: newProductForm.name!,
      tagline: newProductForm.tagline || 'MW Luxury Skincare Formula',
      price: Number(newProductForm.price),
      originalPrice: Number(newProductForm.originalPrice || newProductForm.price),
      image: newProductForm.image!,
      category: newProductForm.category || 'Skincare',
      rating: 5.0,
      reviewCount: 1,
      description: newProductForm.description || 'Luxurious Pakistani skincare treatment formulated for radiant glass glow.',
      volume: newProductForm.volume || '50 ml',
      benefits: ['Promotes glass skin luminosity', 'Dermatologically tested'],
      ingredients: 'Purified Water, Botanical Extracts, Multi-vitamins, Gold Mica.',
      howToUse: 'Apply gently onto cleansed face. Use AM & PM.',
      inStock: newProductForm.inStock ?? true,
      isBestSeller: false,
    };

    const updated = [created, ...inventoryList];
    setInventoryList(updated);
    await saveProductsToDb(updated);
    setIsNewProductModalOpen(false);
    setNewProductForm({
      name: '',
      tagline: '',
      price: 2499,
      originalPrice: 2999,
      image: '',
      category: 'Skincare',
      description: '',
      volume: '50 ml',
      inStock: true,
    });
  };

  const handleDeleteProduct = async (id: string) => {
    if (confirm('Are you sure you want to remove this product from the live catalog?')) {
      const updated = inventoryList.filter(p => p.id !== id);
      setInventoryList(updated);
      await saveProductsToDb(updated);
    }
  };

  // Export orders to CSV
  const handleExportCSV = () => {
    const headers = ['Order Number', 'Date', 'Customer Name', 'Phone', 'City', 'Address', 'Landmark', 'Items', 'Total Amount', 'Status'];
    const rows = orders.map(o => [
      o.orderNumber,
      new Date(o.createdAt).toLocaleString(),
      `"${o.shippingDetails.fullName}"`,
      `"${o.shippingDetails.phone}"`,
      `"${o.shippingDetails.city}"`,
      `"${o.shippingDetails.address.replace(/"/g, '""')}"`,
      `"${o.shippingDetails.landmark.replace(/"/g, '""')}"`,
      `"${o.items.map(i => `${i.productName} (x${i.quantity})`).join(', ')}"`,
      o.totalAmount,
      o.status
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `MW_Cosmetics_Orders_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Download complete customer shipping and order dispatch file
  const handleDownloadCustomerData = (order: Order) => {
    const formattedDate = new Date(order.createdAt).toLocaleString('en-PK', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const itemsSummary = order.items
      .map((item, idx) => 
        `Item ${idx + 1}: ${item.productName}\n` +
        `  Quantity: ${item.quantity}\n` +
        `  Unit Price: Rs. ${item.price.toLocaleString()} PKR\n` +
        `  Subtotal: Rs. ${(item.price * item.quantity).toLocaleString()} PKR`
      )
      .join('\n\n');

    const totalUnits = order.items.reduce((acc, i) => acc + i.quantity, 0);

    const fileContent = `================================================================================
                         MW COSMETICS PAKISTAN
                 COURIER DISPATCH & SHIPPING ORDER FILE
================================================================================
ORDER NUMBER:          #${order.orderNumber}
INTERNAL SYSTEM ID:    ${order.id}
ORDER DATE & TIME:     ${formattedDate}
PAYMENT METHOD:        ${order.paymentMethod}
CURRENT STATUS:        ${order.status}
COD AMOUNT TO COLLECT: Rs. ${order.totalAmount.toLocaleString()} PKR
SHIPPING CHARGE:       FREE NATIONWIDE DELIVERY (Rs. 0)

================================================================================
1. CUSTOMER & SHIPPING DESTINATION DETAILS
================================================================================
Customer Full Name:    ${order.shippingDetails.fullName}
Primary Phone (PK):    ${order.shippingDetails.phone}
Alternate Phone:       ${order.shippingDetails.alternatePhone || 'N/A'}
Email Address:         ${order.shippingDetails.email || 'N/A'}

Destination City:      ${order.shippingDetails.city}, Pakistan
Complete Home Address: ${order.shippingDetails.address}
Nearby Landmark:       ${order.shippingDetails.landmark || 'N/A'}
Delivery Instructions: ${order.shippingDetails.notes || 'Handle with Care. Cash on Delivery.'}

================================================================================
2. ORDERED ITEMS BREAKDOWN
================================================================================
${itemsSummary}

--------------------------------------------------------------------------------
Total Item Units:      ${totalUnits} Units
Total COD to Collect:  Rs. ${order.totalAmount.toLocaleString()} PKR

================================================================================
3. COURIER BOOKING QUICK-COPY (FOR LEOPARDS / TCS / TRAX / POSTEX / CALLCOURIER)
================================================================================
Consignee Name:        ${order.shippingDetails.fullName}
Consignee Contact:     ${order.shippingDetails.phone}
Destination City:      ${order.shippingDetails.city}
Shipping Address:      ${order.shippingDetails.address} (Landmark: ${order.shippingDetails.landmark})
Amount to Collect COD: Rs. ${order.totalAmount}
Parcel Description:    Cosmetics & Skincare Formulations (${totalUnits} items)

================================================================================
4. SHIPPER & STORE VERIFICATION
================================================================================
Store / Brand:         MW Cosmetics Pakistan
Customer Care WhatsApp:03288608585 (+92 328 8608585)
Store Website:         https://www.mwcosmetics.store
Authorized Domains:    mwcosmetics.store, www.mwcosmetics.store
================================================================================
File Generated on:     ${new Date().toISOString()}
`;

    const blob = new Blob([fileContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const cleanCustomerName = order.shippingDetails.fullName.replace(/[^a-zA-Z0-9]/g, '_');
    link.href = url;
    link.download = `MW_Dispatch_Order_${order.orderNumber}_${cleanCustomerName}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Filtered Orders
  const filteredOrders = orders.filter((o) => {
    const matchesSearch = 
      o.orderNumber.toLowerCase().includes(searchOrder.toLowerCase()) ||
      o.shippingDetails.fullName.toLowerCase().includes(searchOrder.toLowerCase()) ||
      o.shippingDetails.phone.includes(searchOrder) ||
      o.shippingDetails.city.toLowerCase().includes(searchOrder.toLowerCase());

    const matchesStatus = statusFilter === 'all' || o.status === statusFilter;
    const matchesCity = cityFilter === 'all' || o.shippingDetails.city === cityFilter;

    return matchesSearch && matchesStatus && matchesCity;
  });

  // KPI calculations
  const totalRevenue = orders.reduce((sum, o) => o.status !== 'Cancelled' ? sum + o.totalAmount : sum, 0);
  const pendingOrdersCount = orders.filter(o => o.status === 'Pending').length;
  const deliveredCount = orders.filter(o => o.status === 'Delivered').length;
  const avgOrderValue = orders.length > 0 ? Math.round(totalRevenue / (orders.length || 1)) : 0;

  // Render Passcode Lock Screen if not authenticated
  if (!isAuthenticated) {
    return (
      <div className="fixed inset-0 z-50 bg-[#1F1417]/95 backdrop-blur-md flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-[#D4AF37]/50 animate-in zoom-in-95">
          {/* Header */}
          <div className="bg-gradient-to-r from-[#2A1418] via-[#3B1C22] to-[#2A1418] p-6 text-white text-center relative border-b border-[#D4AF37]/30">
            <button
              type="button"
              onClick={onClose}
              aria-label="Return to store"
              title="Return to Store"
              className="absolute top-4 right-4 p-1.5 rounded-full text-[#E8C2B9] hover:text-white bg-white/10 hover:bg-white/20 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="w-14 h-14 mx-auto rounded-full bg-gradient-to-tr from-[#D4AF37] to-[#FFF3B0] text-[#2A1418] flex items-center justify-center shadow-lg mb-2">
              <Lock className="w-7 h-7" />
            </div>
            <h2 className="font-serif-luxury text-2xl font-bold">
              MW Admin Access
            </h2>
            <p className="text-xs text-[#E8C2B9] mt-1 tracking-wider uppercase">
              Administrative Passcode Lock
            </p>
          </div>

          <div className="p-6 space-y-5">
            {authError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <p className="text-xs text-[#7A585F] text-center leading-relaxed">
              Enter your administrative security passcode to unlock real-time Pakistani orders, customer contacts, revenue analytics, and inventory management.
            </p>

            <form onSubmit={handleVerifyPasscode} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#4A2E33] uppercase tracking-wider mb-1.5">
                  Security Passcode
                </label>
                <div className="relative">
                  <Key className="absolute left-3.5 top-3 w-4 h-4 text-[#9A7077]" />
                  <input
                    type={showPasscode ? 'text' : 'password'}
                    placeholder="Enter admin passcode"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    maxLength={64}
                    autoFocus
                    className="w-full pl-10 pr-10 py-2.5 bg-[#FFF9F8] border border-[#F2D6D0] rounded-xl text-xs sm:text-sm font-mono tracking-widest text-[#2D1B1E] focus:bg-white focus:outline-hidden focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/20 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode(!showPasscode)}
                    aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                    className="absolute right-3 top-3 text-[#9A7077] hover:text-[#2D1B1E] transition-colors cursor-pointer"
                  >
                    {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#8C646B] mt-2 px-1">
                  <span>Passcode: <code className="bg-gray-100 px-1.5 py-0.5 rounded text-[#8B263E] font-bold font-mono">MWCosmetics@2026#Admin</code></span>
                  <span className="font-mono">{passcode.length} chars</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={passcode.length === 0}
                className="w-full py-3 px-4 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-[#8B263E] to-[#591424] hover:from-[#A02C48] hover:to-[#6E192D] transition-all flex items-center justify-center gap-2 shadow-md disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-[#FFF3B0]" />
                <span>Verify Passcode & Enter Admin Panel</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-[#7A585F] hover:text-[#2D1B1E] hover:bg-gray-100 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Store</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // Full Admin Panel View
  return (
    <div className="fixed inset-0 z-50 bg-[#FBF8F8] overflow-y-auto">
      {/* Top Admin Bar */}
      <header className="sticky top-0 z-30 bg-[#2D161A] text-white border-b border-[#D4AF37]/40 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src={BRAND_ASSETS.logo}
              alt="MW Logo"
              className="w-9 h-9 rounded-full border border-[#D4AF37] object-cover"
            />
            <div>
              <h1 className="font-serif-luxury text-base sm:text-lg font-bold flex items-center gap-2">
                <span>MW Cosmetics</span>
                <span className="text-[10px] uppercase font-mono tracking-widest bg-[#D4AF37] text-[#2D161A] font-bold px-2 py-0.5 rounded-full">
                  Admin Terminal
                </span>
              </h1>
              <p className="text-[10px] text-[#E8C2B9] hidden sm:block">
                Real-Time Pakistani Orders & Cloud Database Management
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs">
            {/* Audio Toggle */}
            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              title={soundEnabled ? 'Mute Order Chime' : 'Enable Order Chime'}
              className={`p-2 rounded-xl flex items-center gap-1.5 transition-colors border ${
                soundEnabled 
                  ? 'bg-[#3B1C22] text-[#FFF3B0] border-[#D4AF37]/50' 
                  : 'bg-white/10 text-gray-400 border-white/10'
              }`}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-[#D4AF37]" /> : <VolumeX className="w-4 h-4" />}
              <span className="hidden md:inline">{soundEnabled ? 'Audio Chime ON' : 'Audio Muted'}</span>
            </button>

            {/* Authenticated Admin Badge */}
            <div className="hidden sm:flex items-center gap-2 bg-white/10 px-3 py-1.5 rounded-xl border border-white/10">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[#FFF3B0] font-medium text-xs">
                Admin Session Active
              </span>
            </div>

            {/* Logout */}
            <button
              type="button"
              onClick={handleLogout}
              title="Lock Admin Panel"
              className="p-2 sm:px-3 sm:py-1.5 rounded-xl bg-red-900/40 hover:bg-red-900/70 text-red-200 border border-red-700/50 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>

            {/* Close Admin View & Return to Store */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Exit admin view"
              title="Return to Store"
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Real-Time Audio-Visual Order Alert Toast */}
        {recentOrderAlert && (
          <div className="bg-gradient-to-r from-[#D4AF37] via-[#FFF3B0] to-[#E8CA65] text-[#2D161A] py-2 px-4 text-xs font-bold flex items-center justify-between animate-bounce shadow-lg">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#8B263E] animate-ping" />
              <span>
                🔔 NEW COD ORDER RECEIVED! Order #{recentOrderAlert.orderNumber} from {recentOrderAlert.shippingDetails.city} — Rs. {recentOrderAlert.totalAmount.toLocaleString()}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setRecentOrderAlert(null)}
              className="text-[#2D161A] hover:opacity-70 p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {selectedCustomerOrder ? (
          /* SINGLE DETAILED CUSTOMER PAGE VIEW WITH DOWNLOAD BUTTON */
          <div className="space-y-6 animate-in fade-in duration-200">
            {/* Top Navigation & Action Bar */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#F2D6D0] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedCustomerOrder(null)}
                  className="py-2 px-3.5 rounded-xl bg-[#FFF2F0] hover:bg-[#FFE5E0] text-[#8B263E] border border-[#F2D6D0] text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Orders List</span>
                </button>

                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-serif-luxury text-lg sm:text-2xl font-bold text-[#2D1B1E]">
                      Customer File: #{selectedCustomerOrder.orderNumber}
                    </h2>
                    <span className={`text-xs font-bold py-0.5 px-2.5 rounded-full border ${STATUS_COLORS[selectedCustomerOrder.status]}`}>
                      {selectedCustomerOrder.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#8C646B] mt-0.5">
                    Order received: {new Date(selectedCustomerOrder.createdAt).toLocaleDateString('en-PK', {
                      weekday: 'long',
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </p>
                </div>
              </div>

              {/* Action Buttons: DOWNLOAD BUTTON & Print & Status Dropdown */}
              <div className="flex items-center gap-2 flex-wrap">
                {/* THE DOWNLOAD BUTTON */}
                <button
                  type="button"
                  onClick={() => handleDownloadCustomerData(selectedCustomerOrder)}
                  className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#8B263E] to-[#68192C] hover:from-[#A02C48] hover:to-[#7A1E34] text-white text-xs font-bold flex items-center gap-2 shadow-md cursor-pointer transition-all border border-[#D4AF37]/50 active:scale-98"
                  title="Download customer's full shipping and order data as file"
                >
                  <Download className="w-4 h-4 text-[#FFF3B0]" />
                  <span>Download Shipping Data File</span>
                </button>

                {/* Print Dispatch Slip */}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="py-2.5 px-3 rounded-xl bg-white hover:bg-gray-50 text-[#3B1C22] border border-[#F2D6D0] text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer"
                  title="Print dispatch slip"
                >
                  <Printer className="w-4 h-4 text-[#8B263E]" />
                  <span className="hidden sm:inline">Print Slip</span>
                </button>

                {/* Update Status Dropdown */}
                <select
                  value={selectedCustomerOrder.status}
                  onChange={(e) => {
                    const next = e.target.value as OrderStatus;
                    handleStatusChange(selectedCustomerOrder.id, next);
                    setSelectedCustomerOrder({
                      ...selectedCustomerOrder,
                      status: next
                    });
                  }}
                  className={`text-xs font-bold py-2 px-3 rounded-xl border cursor-pointer focus:outline-hidden ${STATUS_COLORS[selectedCustomerOrder.status]}`}
                >
                  <option value="Pending">Pending</option>
                  <option value="Confirmed">Confirmed</option>
                  <option value="Shipped">Shipped</option>
                  <option value="Delivered">Delivered</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>
            </div>

            {/* Customer Details & Shipping Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Card 1: Customer Profile & Contact */}
              <div className="bg-white rounded-2xl border border-[#F2D6D0] p-5 shadow-xs space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-[#F2D6D0]">
                  <User className="w-4 h-4 text-[#8B263E]" />
                  <h3 className="font-serif-luxury font-bold text-base text-[#2D1B1E]">
                    Customer Information
                  </h3>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-[#8C646B] block">
                      Customer Full Name
                    </span>
                    <p className="font-bold text-[#2D1B1E] text-base mt-0.5">
                      {selectedCustomerOrder.shippingDetails.fullName}
                    </p>
                  </div>

                  <div>
                    <span className="text-[10px] uppercase font-bold text-[#8C646B] block">
                      Primary Mobile Number (Pakistan)
                    </span>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="font-mono font-bold text-sm text-[#8B263E]">
                        🇵🇰 {selectedCustomerOrder.shippingDetails.phone}
                      </span>
                      <a
                        href={`tel:${selectedCustomerOrder.shippingDetails.phone}`}
                        className="p-1.5 bg-[#FFF2F0] hover:bg-[#FFE5E0] text-[#8B263E] rounded-lg border border-[#F2D6D0] text-[10px] font-bold flex items-center gap-1"
                        title="Call Customer"
                      >
                        <Phone className="w-3 h-3" />
                        <span>Call</span>
                      </a>
                      <a
                        href={`https://wa.me/${selectedCustomerOrder.shippingDetails.phone.replace(/[^0-9]/g, '').replace(/^0/, '92')}?text=Assalam-o-Alaikum%20${encodeURIComponent(selectedCustomerOrder.shippingDetails.fullName)}%2C%20this%20is%20MW%20Cosmetics%20Pakistan%20regarding%20your%20Order%20%23${selectedCustomerOrder.orderNumber}.`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 bg-[#E8F5E9] hover:bg-[#C8E6C9] text-[#2E7D32] rounded-lg border border-[#A5D6A7] text-[10px] font-bold flex items-center gap-1"
                        title="Chat on WhatsApp"
                      >
                        <MessageSquare className="w-3 h-3" />
                        <span>WhatsApp</span>
                      </a>
                    </div>
                  </div>

                  {selectedCustomerOrder.shippingDetails.alternatePhone && (
                    <div>
                      <span className="text-[10px] uppercase font-bold text-[#8C646B] block">
                        Alternate / Backup Phone
                      </span>
                      <p className="font-mono text-[#2D1B1E] mt-0.5">
                        {selectedCustomerOrder.shippingDetails.alternatePhone}
                      </p>
                    </div>
                  )}

                  {selectedCustomerOrder.shippingDetails.email && (
                    <div>
                      <span className="text-[10px] uppercase font-bold text-[#8C646B] block">
                        Email Address
                      </span>
                      <p className="text-[#2D1B1E] mt-0.5">
                        {selectedCustomerOrder.shippingDetails.email}
                      </p>
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#F2D6D0]">
                    <span className="text-[10px] uppercase font-bold text-[#8C646B] block">
                      Payment Type
                    </span>
                    <span className="inline-block mt-1 bg-[#E8F5E9] text-[#2E7D32] border border-[#A5D6A7] px-2.5 py-1 rounded-lg font-bold text-xs">
                      💵 Cash on Delivery (COD)
                    </span>
                  </div>
                </div>
              </div>

              {/* Card 2: Complete Shipping Destination Address */}
              <div className="bg-white rounded-2xl border border-[#F2D6D0] p-5 shadow-xs space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-[#F2D6D0]">
                  <MapPin className="w-4 h-4 text-[#8B263E]" />
                  <h3 className="font-serif-luxury font-bold text-base text-[#2D1B1E]">
                    Delivery Destination
                  </h3>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-[#8C646B] block">
                      Destination City
                    </span>
                    <p className="font-bold text-sm text-[#2D1B1E] mt-0.5 bg-[#FFF8F7] p-2.5 rounded-xl border border-[#F2D6D0]">
                      📍 {selectedCustomerOrder.shippingDetails.city}, Pakistan
                    </p>
                  </div>

                  <div>
                    <span className="text-[10px] uppercase font-bold text-[#8C646B] block">
                      Full House / Street / Area Address
                    </span>
                    <p className="text-[#3B1C22] mt-1 leading-relaxed bg-[#FFF8F7] p-2.5 rounded-xl border border-[#F2D6D0] font-medium">
                      {selectedCustomerOrder.shippingDetails.address}
                    </p>
                  </div>

                  <div>
                    <span className="text-[10px] uppercase font-bold text-[#8C646B] block">
                      Nearby Landmark / Famous Place
                    </span>
                    <p className="text-[#8B263E] mt-1 font-semibold bg-[#FFF2F0] p-2.5 rounded-xl border border-[#F2D6D0]">
                      🏛️ {selectedCustomerOrder.shippingDetails.landmark || 'None specified'}
                    </p>
                  </div>

                  {selectedCustomerOrder.shippingDetails.notes && (
                    <div>
                      <span className="text-[10px] uppercase font-bold text-[#8C646B] block">
                        Special Courier / Rider Instructions
                      </span>
                      <p className="text-gray-700 italic mt-1 bg-amber-50 p-2 rounded-xl border border-amber-200">
                        "{selectedCustomerOrder.shippingDetails.notes}"
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Card 3: Dispatch Slip & Processing */}
              <div className="bg-white rounded-2xl border border-[#F2D6D0] p-5 shadow-xs space-y-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-[#F2D6D0]">
                    <div className="flex items-center gap-2">
                      <Truck className="w-4 h-4 text-[#D4AF37]" />
                      <h3 className="font-serif-luxury font-bold text-base text-[#2D1B1E]">
                        Dispatch & Courier Processing
                      </h3>
                    </div>
                    <span className="text-[10px] font-bold text-[#8B263E] bg-[#FFF2F0] px-2 py-0.5 rounded-full border border-[#D4AF37]/30">
                      Rider Ready
                    </span>
                  </div>

                  <p className="text-[11px] text-[#7A585F] mt-3">
                    Fast booking format for Trax, Leopards, TCS, Call Courier, or PostEx:
                  </p>

                  <div className="mt-2.5 bg-[#FFF9F8] p-3 rounded-xl border border-[#F2D6D0] text-[11px] font-mono space-y-1 text-[#2D1B1E]">
                    <p><strong>Name:</strong> {selectedCustomerOrder.shippingDetails.fullName}</p>
                    <p><strong>Phone:</strong> {selectedCustomerOrder.shippingDetails.phone}</p>
                    <p><strong>City:</strong> {selectedCustomerOrder.shippingDetails.city}</p>
                    <p className="truncate"><strong>Address:</strong> {selectedCustomerOrder.shippingDetails.address}</p>
                    <p><strong>Landmark:</strong> {selectedCustomerOrder.shippingDetails.landmark}</p>
                    <p className="text-[#8B263E] font-bold"><strong>COD Amount:</strong> Rs. {selectedCustomerOrder.totalAmount}</p>
                  </div>

                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() => {
                        const bookingSlip = `Consignee: ${selectedCustomerOrder.shippingDetails.fullName}\nPhone: ${selectedCustomerOrder.shippingDetails.phone}\nCity: ${selectedCustomerOrder.shippingDetails.city}\nAddress: ${selectedCustomerOrder.shippingDetails.address}\nLandmark: ${selectedCustomerOrder.shippingDetails.landmark}\nCOD Amount: Rs. ${selectedCustomerOrder.totalAmount}\nItems: ${selectedCustomerOrder.items.map(i => `${i.productName} (x${i.quantity})`).join(', ')}`;
                        navigator.clipboard.writeText(bookingSlip);
                        setCopiedCustomerSlip(true);
                        setTimeout(() => setCopiedCustomerSlip(false), 2000);
                      }}
                      className="w-full py-2 px-3 bg-[#FFF2F0] hover:bg-[#FFE5E0] text-[#8B263E] border border-[#F2D6D0] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {copiedCustomerSlip ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedCustomerSlip ? 'Copied to Clipboard!' : 'Copy Courier Booking Text'}</span>
                    </button>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#F2D6D0]">
                  {/* Download Button on Processing Card */}
                  <button
                    type="button"
                    onClick={() => handleDownloadCustomerData(selectedCustomerOrder)}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#8B263E] hover:bg-[#A02C48] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-[#FFF3B0]" />
                    <span>Download Shipping & Order File</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Order Items Table & Parcel Breakdown */}
            <div className="bg-white rounded-2xl border border-[#F2D6D0] p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#F2D6D0]">
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#8B263E]" />
                  <h3 className="font-serif-luxury font-bold text-base text-[#2D1B1E]">
                    Parcel Items & Product Breakdown
                  </h3>
                </div>
                <span className="text-xs font-bold text-[#8B263E]">
                  {selectedCustomerOrder.items.reduce((acc, i) => acc + i.quantity, 0)} Total Units
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#FFF8F7] text-[#4A2E33] border-b border-[#F2D6D0] font-bold text-[11px] uppercase tracking-wider">
                      <th className="py-2.5 px-3">Product Name</th>
                      <th className="py-2.5 px-3">Unit Price</th>
                      <th className="py-2.5 px-3">Quantity</th>
                      <th className="py-2.5 px-3 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2D6D0]">
                    {selectedCustomerOrder.items.map((item, idx) => (
                      <tr key={idx} className="hover:bg-[#FFFDFD]">
                        <td className="py-3 px-3 flex items-center gap-3">
                          <img
                            src={item.image}
                            alt={item.productName}
                            className="w-10 h-10 rounded-xl object-cover border border-[#F2D6D0]"
                          />
                          <div>
                            <p className="font-bold text-[#2D1B1E]">{item.productName}</p>
                            <p className="text-[10px] text-gray-500 font-mono">ID: {item.productId}</p>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-medium text-gray-700">
                          Rs. {item.price.toLocaleString()}
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-bold text-[#8B263E] bg-[#FFF2F0] px-2 py-0.5 rounded-md">
                            {item.quantity}×
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-[#2D1B1E]">
                          Rs. {(item.price * item.quantity).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Total Calculation Strip */}
              <div className="pt-4 border-t border-[#F2D6D0] flex flex-col sm:flex-row items-center justify-between gap-4 bg-[#FFF9F8] p-4 rounded-xl">
                <div className="text-xs text-[#7A585F] space-y-0.5">
                  <p>• Shipping Charges: <strong>FREE Delivery Across Pakistan</strong></p>
                  <p>• Payment Method: <strong>Cash on Delivery (COD)</strong></p>
                </div>

                <div className="text-right">
                  <span className="text-xs text-[#8C646B] block">Total Amount to Collect from Customer:</span>
                  <span className="font-serif-luxury text-2xl font-extrabold text-[#8B263E]">
                    Rs. {selectedCustomerOrder.totalAmount.toLocaleString()} PKR
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* ALL ORDERS & INVENTORY VIEW */
          <>
            {/* KPI Dashboard Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white p-4 rounded-2xl border border-[#F2D6D0] shadow-xs">
            <div className="flex items-center justify-between text-xs text-[#8C646B] mb-1">
              <span>Gross COD Revenue</span>
              <TrendingUp className="w-4 h-4 text-[#2E7D32]" />
            </div>
            <p className="font-serif-luxury text-xl sm:text-2xl font-bold text-[#2D1B1E]">
              Rs. {totalRevenue.toLocaleString()}
            </p>
            <p className="text-[10px] text-[#2E7D32] mt-0.5">Nationwide COD volume</p>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-[#F2D6D0] shadow-xs">
            <div className="flex items-center justify-between text-xs text-[#8C646B] mb-1">
              <span>Total Orders</span>
              <Package className="w-4 h-4 text-[#8B263E]" />
            </div>
            <p className="font-serif-luxury text-xl sm:text-2xl font-bold text-[#2D1B1E]">
              {orders.length}
            </p>
            <p className="text-[10px] text-[#8C646B] mt-0.5">{deliveredCount} parcels delivered</p>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-[#F2D6D0] shadow-xs">
            <div className="flex items-center justify-between text-xs text-[#8C646B] mb-1">
              <span>Pending Dispatch</span>
              <Clock className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <p className="font-serif-luxury text-xl sm:text-2xl font-bold text-[#D4AF37]">
              {pendingOrdersCount}
            </p>
            <p className="text-[10px] text-[#8C646B] mt-0.5">Requires 3-4 day booking</p>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-[#F2D6D0] shadow-xs">
            <div className="flex items-center justify-between text-xs text-[#8C646B] mb-1">
              <span>Avg. Basket Value</span>
              <Sparkles className="w-4 h-4 text-[#B8860B]" />
            </div>
            <p className="font-serif-luxury text-xl sm:text-2xl font-bold text-[#2D1B1E]">
              Rs. {avgOrderValue.toLocaleString()}
            </p>
            <p className="text-[10px] text-[#8C646B] mt-0.5">Average PKR per checkout</p>
          </div>
        </div>

        {/* Storewide Promotional Discount Control (Saved in Firebase) */}
        <form
          onSubmit={handleSaveDiscount}
          className="bg-white p-4 sm:p-5 rounded-2xl border border-[#F2D6D0] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FFF2F0] border border-[#F2D6D0] flex items-center justify-center shrink-0">
              <Tag className="w-5 h-5 text-[#8B263E]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-serif-luxury text-sm sm:text-base font-bold text-[#2D1B1E]">
                  Storewide Discount Percentage
                </h3>
                <span className="text-[10px] font-bold uppercase tracking-wider bg-[#FFF2F0] text-[#8B263E] px-2 py-0.5 rounded-full border border-[#D4AF37]/40">
                  Active: {discountPercentage > 0 ? `${discountPercentage}% OFF` : 'No Discount'}
                </span>
              </div>
              <p className="text-[11px] text-[#7A585F] mt-0.5">
                Updates the homepage top banner and all product discount badges in real time (enter 0 to hide).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <div className="relative flex items-center">
              <input
                type="number"
                min={0}
                max={99}
                step={1}
                value={discountInput}
                onChange={(e) => {
                  setDiscountInput(e.target.value);
                  if (discountSaveStatus !== 'idle') setDiscountSaveStatus('idle');
                }}
                placeholder="e.g. 20, 25, 30, 40"
                aria-label="Discount Percentage"
                className="w-32 sm:w-36 pl-3 pr-8 py-2 bg-[#FFFDFD] border border-[#F2D6D0] rounded-xl text-xs sm:text-sm font-bold text-[#2D1B1E] focus:outline-hidden focus:border-[#D4AF37]"
              />
              <span className="absolute right-3 text-xs font-bold text-[#8C646B] pointer-events-none">%</span>
            </div>

            <button
              type="submit"
              disabled={isSavingDiscount}
              className="py-2 px-4 rounded-xl bg-[#8B263E] hover:bg-[#A02C48] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5 text-[#FFF3B0]" />
              <span>{isSavingDiscount ? 'Saving...' : 'Save / Update'}</span>
            </button>

            {discountSaveStatus === 'saved' && (
              <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                Saved to Firebase!
              </span>
            )}
            {discountSaveStatus === 'local' && (
              <span className="text-xs font-bold text-amber-700">
                Saved locally (check Firestore rules for /settings)
              </span>
            )}
            {discountSaveStatus === 'error' && (
              <span className="text-xs font-bold text-red-600">
                Enter 0–99
              </span>
            )}
          </div>
        </form>

        {/* Tab Navigation: Orders vs Inventory */}
        <div className="flex items-center justify-between border-b border-[#F2D6D0] pb-2">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`py-2 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'orders'
                  ? 'bg-[#3B1C22] text-[#FFF3B0] shadow-xs'
                  : 'bg-white text-[#523A3E] hover:bg-[#FFF2F0]'
              }`}
            >
              <Package className="w-4 h-4" />
              <span>Real-Time Orders ({orders.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('inventory')}
              className={`py-2 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'inventory'
                  ? 'bg-[#3B1C22] text-[#FFF3B0] shadow-xs'
                  : 'bg-white text-[#523A3E] hover:bg-[#FFF2F0]'
              }`}
            >
              <Edit3 className="w-4 h-4" />
              <span>Product Inventory ({inventoryList.length})</span>
            </button>
          </div>

          {activeTab === 'orders' ? (
            <button
              type="button"
              onClick={handleExportCSV}
              className="py-2 px-3 rounded-xl bg-white hover:bg-[#FFF8F7] border border-[#F2D6D0] text-xs font-semibold text-[#4A2E33] flex items-center gap-1.5 shadow-2xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#8B263E]" />
              <span className="hidden sm:inline">Export Courier CSV</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsNewProductModalOpen(true)}
              className="py-2 px-3.5 rounded-xl bg-[#8B263E] hover:bg-[#A02C48] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#FFF3B0]" />
              <span>Add New Product</span>
            </button>
          )}
        </div>

        {/* TAB 1: Real-Time Orders Table */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            {/* Search & Filter Bar */}
            <div className="bg-white p-3.5 rounded-2xl border border-[#F2D6D0] flex flex-wrap gap-2.5 items-center justify-between">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Filter by Order ID, customer, phone (03XX), or city..."
                  value={searchOrder}
                  onChange={(e) => setSearchOrder(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-[#FFFDFD] border border-[#F2D6D0] rounded-xl text-xs text-[#2D1B1E] focus:outline-hidden focus:border-[#D4AF37]"
                />
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-2 bg-[#FFFDFD] border border-[#F2D6D0] rounded-xl text-xs text-[#2D1B1E] focus:outline-hidden cursor-pointer"
                >
                  <option value="all">All Statuses</option>
                  <option value="Pending">Pending</option>
                  <option value="Shipped">Shipped</option>
                  <option value="Delivered">Delivered</option>
                  <option value="Cancelled">Cancelled</option>
                </select>

                <select
                  value={cityFilter}
                  onChange={(e) => setCityFilter(e.target.value)}
                  className="px-3 py-2 bg-[#FFFDFD] border border-[#F2D6D0] rounded-xl text-xs text-[#2D1B1E] focus:outline-hidden cursor-pointer"
                >
                  <option value="all">All Cities</option>
                  {PAKISTAN_CITIES.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Orders Table */}
            <div className="bg-white rounded-2xl border border-[#F2D6D0] overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FFF8F7] text-[#4A2E33] border-b border-[#F2D6D0] uppercase tracking-wider text-[11px] font-bold">
                      <th className="py-3.5 px-4">Order ID & Date</th>
                      <th className="py-3.5 px-4">Customer Details</th>
                      <th className="py-3.5 px-4">Delivery Address & Landmark</th>
                      <th className="py-3.5 px-4">Items & Quantities</th>
                      <th className="py-3.5 px-4">Total Amount</th>
                      <th className="py-3.5 px-4">Status Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2D6D0]">
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-gray-500">
                          <Package className="w-8 h-8 mx-auto text-gray-300 mb-2" />
                          <p className="font-semibold text-sm">No orders found</p>
                          <p className="text-xs text-gray-400">Try adjusting your search or filters.</p>
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map((order) => {
                        return (
                          <tr 
                            key={order.id} 
                            onClick={() => setSelectedCustomerOrder(order)}
                            className="hover:bg-[#FFF5F3] transition-colors cursor-pointer group"
                            title="Click to view full customer details and download shipping file"
                          >
                            {/* Order ID & Date */}
                            <td className="py-4 px-4 align-top">
                              <span className="font-mono font-bold text-sm text-[#8B263E] group-hover:underline block">
                                #{order.orderNumber}
                              </span>
                              <span className="text-[11px] text-[#8C646B] block mt-0.5">
                                {new Date(order.createdAt).toLocaleDateString('en-PK', {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}
                              </span>
                              <span className="inline-block mt-1 text-[10px] bg-gray-100 px-1.5 py-0.2 rounded text-gray-600">
                                COD
                              </span>
                            </td>

                            {/* Customer */}
                            <td className="py-4 px-4 align-top">
                              <p className="font-bold text-[#2D1B1E] text-sm group-hover:text-[#8B263E] transition-colors">
                                {order.shippingDetails.fullName}
                              </p>
                              <a 
                                href={`tel:${order.shippingDetails.phone}`} 
                                onClick={(e) => e.stopPropagation()}
                                className="text-xs font-semibold text-[#8B263E] hover:underline flex items-center gap-1 mt-0.5"
                              >
                                🇵🇰 {order.shippingDetails.phone}
                              </a>
                              {order.shippingDetails.alternatePhone && (
                                <p className="text-[10px] text-gray-500">
                                  Alt: {order.shippingDetails.alternatePhone}
                                </p>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedCustomerOrder(order);
                                }}
                                className="mt-1.5 text-[10px] font-bold text-[#8B263E] bg-[#FFF2F0] hover:bg-[#FFE5E0] px-2 py-0.5 rounded-md border border-[#F2D6D0] flex items-center gap-1 transition-colors cursor-pointer"
                                title="View customer file and download dispatch data"
                              >
                                <FileText className="w-3 h-3 text-[#D4AF37]" />
                                <span>View Details & Download</span>
                              </button>
                            </td>

                            {/* Address & Landmark */}
                            <td className="py-4 px-4 align-top max-w-xs">
                              <span className="font-bold text-[#2D1B1E] block text-xs">
                                📍 {order.shippingDetails.city}
                              </span>
                              <p className="text-[#523A3E] text-[11px] line-clamp-2 mt-0.5">
                                {order.shippingDetails.address}
                              </p>
                              <p className="text-[11px] text-[#8B263E] mt-1 font-medium bg-[#FFF5F3] px-2 py-0.5 rounded-md inline-block">
                                Landmark: {order.shippingDetails.landmark}
                              </p>
                              {order.shippingDetails.notes && (
                                <p className="text-[10px] text-gray-500 italic mt-0.5">
                                  Note: {order.shippingDetails.notes}
                                </p>
                              )}
                            </td>

                            {/* Items */}
                            <td className="py-4 px-4 align-top">
                              <div className="space-y-1">
                                {order.items.map((item, i) => (
                                  <div key={i} className="flex items-center gap-1.5 text-[11px]">
                                    <span className="font-bold text-[#8B263E] bg-[#FFF2F0] px-1.5 py-0.2 rounded-md">
                                      {item.quantity}×
                                    </span>
                                    <span className="font-medium text-[#2D1B1E] truncate max-w-[150px]">
                                      {item.productName}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </td>

                            {/* Total Amount */}
                            <td className="py-4 px-4 align-top">
                              <span className="font-serif-luxury font-bold text-sm text-[#2D1B1E] block">
                                Rs. {order.totalAmount.toLocaleString()}
                              </span>
                              <span className="text-[10px] text-emerald-600 font-semibold block">
                                Free Shipping
                              </span>
                            </td>

                            {/* Status Selector */}
                            <td className="py-4 px-4 align-top">
                              <select
                                value={order.status}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => handleStatusChange(order.id, e.target.value as OrderStatus)}
                                className={`text-xs font-bold py-1.5 px-2.5 rounded-xl border cursor-pointer focus:outline-hidden ${STATUS_COLORS[order.status]}`}
                              >
                                <option value="Pending">Pending</option>
                                <option value="Shipped">Shipped</option>
                                <option value="Delivered">Delivered</option>
                                <option value="Cancelled">Cancelled</option>
                              </select>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Product Inventory Management */}
        {activeTab === 'inventory' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {inventoryList.map((product) => (
                <div 
                  key={product.id}
                  className="bg-white rounded-2xl border border-[#F2D6D0] p-4 shadow-xs flex flex-col justify-between"
                >
                  <div>
                    <div className="relative aspect-video rounded-xl overflow-hidden mb-3 bg-gray-50 border border-[#F2D6D0]">
                      <img
                        src={product.image}
                        alt={product.name}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-2 right-2 bg-white/90 backdrop-blur-xs text-[10px] font-bold px-2 py-0.5 rounded-full text-[#8B263E]">
                        {product.category}
                      </span>
                    </div>

                    <h3 className="font-serif-luxury font-bold text-base text-[#2D1B1E]">
                      {product.name}
                    </h3>
                    <p className="text-xs text-[#8C646B] line-clamp-1 mt-0.5">
                      {product.tagline}
                    </p>

                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="font-bold text-base text-[#2D1B1E]">
                        Rs. {product.price.toLocaleString()}
                      </span>
                      {product.originalPrice && (
                        <span className="text-xs text-gray-400 line-through">
                          Rs. {product.originalPrice.toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 mt-3 border-t border-[#F2D6D0] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingProduct(product)}
                      className="flex-1 py-1.5 px-3 bg-[#FFF2F0] hover:bg-[#FFE5E0] text-[#8B263E] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Item</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteProduct(product.id)}
                      className="p-1.5 text-gray-400 hover:text-red-600 rounded-xl hover:bg-red-50 transition-colors"
                      title="Delete Product"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </>
    )}
  </main>

      {/* Edit Product Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-[#D4AF37] space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-serif-luxury text-lg font-bold text-[#2D1B1E]">
                Update Product Information
              </h3>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="text-gray-400 hover:text-black p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#4A2E33] uppercase mb-1">Product Title</label>
                <input
                  type="text"
                  value={editingProduct.name}
                  onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                  className="w-full p-2.5 border rounded-xl"
                />
              </div>

              <div>
                <label className="block font-bold text-[#4A2E33] uppercase mb-1">Tagline</label>
                <input
                  type="text"
                  value={editingProduct.tagline}
                  onChange={(e) => setEditingProduct({ ...editingProduct, tagline: e.target.value })}
                  className="w-full p-2.5 border rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#4A2E33] uppercase mb-1">Price in PKR</label>
                  <input
                    type="number"
                    value={editingProduct.price}
                    onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                    className="w-full p-2.5 border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#4A2E33] uppercase mb-1">Original Price (Strike)</label>
                  <input
                    type="number"
                    value={editingProduct.originalPrice || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, originalPrice: Number(e.target.value) })}
                    className="w-full p-2.5 border rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#4A2E33] uppercase mb-1">Image URL</label>
                <input
                  type="text"
                  value={editingProduct.image}
                  onChange={(e) => setEditingProduct({ ...editingProduct, image: e.target.value })}
                  className="w-full p-2.5 border rounded-xl font-mono text-[11px]"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="flex-1 py-2 rounded-xl border text-xs font-semibold text-gray-600 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveProductEdit}
                className="flex-1 py-2 rounded-xl bg-[#8B263E] text-white text-xs font-bold hover:bg-[#A02C48] flex items-center justify-center gap-1.5 shadow-xs"
              >
                <Save className="w-4 h-4 text-[#FFF3B0]" />
                <span>Save Changes to Database</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add New Product Modal */}
      {isNewProductModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleCreateNewProduct} className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-[#D4AF37] space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-serif-luxury text-lg font-bold text-[#2D1B1E]">
                Add New Product to MW Cosmetics Catalog
              </h3>
              <button
                type="button"
                onClick={() => setIsNewProductModalOpen(false)}
                className="text-gray-400 hover:text-black p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#4A2E33] uppercase mb-1">Product Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 24K Gold Radiant Beauty Elixir"
                  value={newProductForm.name}
                  onChange={(e) => setNewProductForm({ ...newProductForm, name: e.target.value })}
                  className="w-full p-2.5 border rounded-xl"
                />
              </div>

              <div>
                <label className="block font-bold text-[#4A2E33] uppercase mb-1">Tagline</label>
                <input
                  type="text"
                  placeholder="e.g. Infused with pure saffron & gold dust"
                  value={newProductForm.tagline}
                  onChange={(e) => setNewProductForm({ ...newProductForm, tagline: e.target.value })}
                  className="w-full p-2.5 border rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#4A2E33] uppercase mb-1">Price (PKR) *</label>
                  <input
                    type="number"
                    required
                    placeholder="2499"
                    value={newProductForm.price}
                    onChange={(e) => setNewProductForm({ ...newProductForm, price: Number(e.target.value) })}
                    className="w-full p-2.5 border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#4A2E33] uppercase mb-1">Category</label>
                  <select
                    value={newProductForm.category}
                    onChange={(e) => setNewProductForm({ ...newProductForm, category: e.target.value })}
                    className="w-full p-2.5 border rounded-xl"
                  >
                    <option value="Cleanser">Cleanser</option>
                    <option value="Serums & Treatments">Serums & Treatments</option>
                    <option value="Moisturizer">Moisturizer</option>
                    <option value="Sunscreen">Sunscreen</option>
                    <option value="Skincare Kit">Skincare Kit</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#4A2E33] uppercase mb-1">Image URL (Cloudinary or Direct Image) *</label>
                <input
                  type="url"
                  required
                  placeholder="https://images.unsplash.com/..."
                  value={newProductForm.image}
                  onChange={(e) => setNewProductForm({ ...newProductForm, image: e.target.value })}
                  className="w-full p-2.5 border rounded-xl font-mono text-[11px]"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => setIsNewProductModalOpen(false)}
                className="flex-1 py-2 rounded-xl border text-xs font-semibold text-gray-600 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2 rounded-xl bg-[#8B263E] text-white text-xs font-bold hover:bg-[#A02C48] flex items-center justify-center gap-1.5 shadow-xs"
              >
                <Plus className="w-4 h-4 text-[#FFF3B0]" />
                <span>Publish Product</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
