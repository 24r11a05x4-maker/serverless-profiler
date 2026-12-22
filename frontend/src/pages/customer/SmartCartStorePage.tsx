import React, { useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  CreditCard,
  Heart,
  History,
  LogIn,
  LogOut,
  Package,
  Search,
  Shield,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Star,
  Trash2,
  User,
  X,
} from "lucide-react";
import { api, setStoredToken } from "../../services/api";
import { formatINR } from "../../utils/formatters";
import type {
  StoreCart,
  StoreOrder,
  StoreProduct,
  StoreUser,
  StoreWishlistItem,
} from "../../types";

interface SmartCartStorePageProps {
  currentUser: StoreUser | null;
  onUserChanged: (user: StoreUser | null) => void;
  onOpenAdminDashboard: () => void;
}

export const SmartCartStorePage: React.FC<SmartCartStorePageProps> = ({
  currentUser,
  onUserChanged,
  onOpenAdminDashboard,
}) => {
  const [categories, setCategories] = useState<string[]>([]);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [cart, setCart] = useState<StoreCart>({
    items: [],
    item_count: 0,
    subtotal_usd: 0,
    shipping_usd: 0,
    total_usd: 0,
  });
  const [wishlist, setWishlist] = useState<StoreWishlistItem[]>([]);
  const [orders, setOrders] = useState<StoreOrder[]>([]);

  const [searchInput, setSearchInput] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [sortBy, setSortBy] = useState("featured");
  const [inStockOnly, setInStockOnly] = useState(false);

  const [detailProduct, setDetailProduct] = useState<StoreProduct | null>(null);
  const [drawer, setDrawer] = useState<
    "none" | "cart" | "wishlist" | "orders" | "checkout" | "auth"
  >("none");
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authName, setAuthName] = useState("");
  const [authPassword, setAuthPassword] = useState("");

  const [promoCode, setPromoCode] = useState("");
  const [promoPreview, setPromoPreview] = useState<{
    discount_usd: number;
    total_usd: number;
    promo_applied?: string | null;
  } | null>(null);
  const [customerName, setCustomerName] = useState(currentUser?.full_name || "Maya Patel");
  const [shippingAddress, setShippingAddress] = useState(
    "42 Cloud Harbor Way, Seattle, WA 98101"
  );
  const [paymentMethod, setPaymentMethod] = useState("card");
  const [simulatePaymentFailure, setSimulatePaymentFailure] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<StoreOrder | null>(null);

  const [sessionReqCount, setSessionReqCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const track = () => setSessionReqCount((c) => c + 1);

  const notify = (type: "ok" | "err", text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 3800);
  };

  const loadStoreInitial = async () => {
    setLoading(true);
    try {
      const [cats, prods, c, w] = await Promise.all([
        api.getCategories(),
        api.getProducts(),
        api.getCart(),
        api.getWishlist(),
      ]);
      setCategories(["All", ...cats.categories]);
      setProducts(prods.items);
      setCart(c);
      setWishlist(w.items);
      setSessionReqCount((n) => n + 4);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Failed to load SmartCart");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStoreInitial();
  }, []);

  useEffect(() => {
    if (currentUser?.full_name) {
      setCustomerName(currentUser.full_name);
    }
  }, [currentUser]);

  const fetchProducts = async (opts?: {
    q?: string;
    category?: string;
    sort?: string;
    inStock?: boolean;
  }) => {
    const res = await api.getProducts({
      q: opts?.q !== undefined ? opts.q : activeSearch,
      category: opts?.category !== undefined ? opts.category : selectedCategory,
      sort: opts?.sort !== undefined ? opts.sort : sortBy,
      inStock: opts?.inStock !== undefined ? opts.inStock : inStockOnly,
    });
    setProducts(res.items);
    track();
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActiveSearch(searchInput);
    await fetchProducts({ q: searchInput });
  };

  const handleCategoryChange = async (cat: string) => {
    setSelectedCategory(cat);
    await fetchProducts({ category: cat });
  };

  const handleSortChange = async (nextSort: string) => {
    setSortBy(nextSort);
    await fetchProducts({ sort: nextSort });
  };

  const handleOpenDetail = async (productId: number) => {
    track();
    try {
      const p = await api.getProductDetail(productId);
      setDetailProduct(p);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Product not found (404 recorded)");
    }
  };

  const handleAddToCart = async (productId: number, quantity = 1) => {
    track();
    try {
      const updated = await api.addToCart(productId, quantity);
      setCart(updated);
      notify("ok", "Added to cart");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Could not add to cart");
    }
  };

  const handleUpdateQty = async (itemId: number, qty: number) => {
    track();
    try {
      const updated = await api.updateCartItem(itemId, qty);
      setCart(updated);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Could not update cart");
    }
  };

  const handleRemoveCart = async (itemId: number) => {
    track();
    const updated = await api.removeCartItem(itemId);
    setCart(updated);
  };

  const isInWishlist = (productId: number) => wishlist.some((w) => w.product_id === productId);

  const handleToggleWishlist = async (productId: number) => {
    track();
    try {
      if (isInWishlist(productId)) {
        const res = await api.removeFromWishlist(productId);
        setWishlist(res.items);
        notify("ok", "Removed from wishlist");
      } else {
        const res = await api.addToWishlist(productId);
        setWishlist(res.items);
        notify("ok", "Saved to wishlist");
      }
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Wishlist update failed");
    }
  };

  const handleOpenOrders = async () => {
    track();
    setDrawer("orders");
    const res = await api.getOrders();
    setOrders(res.items);
  };

  const handleStartCheckout = async () => {
    track();
    try {
      const preview = await api.previewCheckout(promoCode || undefined);
      setPromoPreview({
        discount_usd: preview.discount_usd,
        total_usd: preview.total_usd,
        promo_applied: preview.promo_applied,
      });
      setConfirmedOrder(null);
      setDrawer("checkout");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Checkout failed");
    }
  };

  const handleApplyPromo = async () => {
    track();
    try {
      const preview = await api.previewCheckout(promoCode);
      setPromoPreview({
        discount_usd: preview.discount_usd,
        total_usd: preview.total_usd,
        promo_applied: preview.promo_applied,
      });
      notify("ok", `Promo ${preview.promo_applied || ""} applied`);
    } catch (err) {
      setPromoPreview(null);
      notify("err", err instanceof Error ? err.message : "Invalid promo code");
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    track();
    try {
      const order = await api.placeOrder({
        customer_name: customerName,
        shipping_address: shippingAddress,
        payment_method: paymentMethod,
        promo_code: promoCode || undefined,
        simulate_payment_failure: simulatePaymentFailure,
      });
      setConfirmedOrder(order);
      setCart({ items: [], item_count: 0, subtotal_usd: 0, shipping_usd: 0, total_usd: 0 });
      setPromoPreview(null);
      await fetchProducts();
      notify("ok", `Order ${order.order_number} confirmed!`);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Order failed");
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    track();
    try {
      const res =
        authMode === "login"
          ? await api.login(authEmail, authPassword)
          : await api.register(authEmail, authName, authPassword);
      setStoredToken(res.access_token);
      onUserChanged(res.user);
      setDrawer("none");
      const [c, w] = await Promise.all([api.getCart(), api.getWishlist()]);
      setCart(c);
      setWishlist(w.items);
      notify("ok", `Welcome back, ${res.user.full_name}`);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Authentication failed");
    }
  };

  const handleDemoCustomerLogin = async () => {
    track();
    const res = await api.login("customer@smartcart.local", "SmartCart123!");
    setStoredToken(res.access_token);
    onUserChanged(res.user);
    setDrawer("none");
    const [c, w] = await Promise.all([api.getCart(), api.getWishlist()]);
    setCart(c);
    setWishlist(w.items);
    notify("ok", `Signed in as ${res.user.full_name}`);
  };

  const handleLogout = async () => {
    setStoredToken(null);
    onUserChanged(null);
    const [c, w] = await Promise.all([api.getCart(), api.getWishlist()]);
    setCart(c);
    setWishlist(w.items);
    notify("ok", "Signed out");
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Crisp Retail Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 shadow-md shadow-indigo-500/20">
              <ShoppingBag className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="text-lg font-extrabold tracking-tight text-slate-900">
                Smart<span className="text-indigo-600">Cart</span>
              </div>
              <div className="text-[11px] font-medium text-slate-500">
                Modern Tech &amp; Workspace Store
              </div>
            </div>
          </div>

          {/* Search */}
          <form onSubmit={handleSearchSubmit} className="flex flex-1 max-w-md items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search laptops, monitors, audio..."
                className="w-full rounded-xl border border-slate-200 bg-slate-100/80 pl-10 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition"
            >
              Search
            </button>
          </form>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setDrawer("wishlist")}
              className="relative inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
            >
              <Heart className="h-4 w-4 text-rose-500" />
              <span className="hidden sm:inline">Wishlist</span>
              {wishlist.length > 0 && (
                <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-600">
                  {wishlist.length}
                </span>
              )}
            </button>

            <button
              onClick={() => setDrawer("cart")}
              className="relative inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 border border-indigo-200 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition"
            >
              <ShoppingCart className="h-4 w-4" />
              <span>Cart</span>
              <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {cart.item_count}
              </span>
            </button>

            <button
              onClick={handleOpenOrders}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
            >
              <History className="h-4 w-4 text-slate-500" />
              <span className="hidden sm:inline">Orders</span>
            </button>

            {currentUser ? (
              <div className="flex items-center gap-1.5">
                <span className="hidden md:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700">
                  <User className="h-3.5 w-3.5 text-indigo-600" />
                  <span>{currentUser.full_name}</span>
                </span>
                <button
                  onClick={handleLogout}
                  className="rounded-xl border border-slate-200 bg-white p-2 text-slate-500 hover:text-rose-600"
                  title="Sign Out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setDrawer("auth")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <LogIn className="h-3.5 w-3.5 text-indigo-600" />
                <span>Sign In</span>
              </button>
            )}

            <button
              onClick={onOpenAdminDashboard}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-slate-900 to-indigo-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95 transition"
            >
              <Shield className="h-3.5 w-3.5 text-cyan-300" />
              <span>Admin Profiler</span>
            </button>
          </div>
        </div>
      </header>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50">
          <div
            className={`rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-xl ${
              toast.type === "ok"
                ? "border-emerald-200 bg-emerald-600 text-white"
                : "border-rose-200 bg-rose-600 text-white"
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      {/* Floating Telemetry Capture Pill */}
      <div className="fixed bottom-5 left-5 z-40 hidden sm:block">
        <button
          onClick={onOpenAdminDashboard}
          className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-white/95 px-4 py-2 text-xs font-semibold text-slate-700 shadow-lg backdrop-blur-md hover:border-indigo-300 transition"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <Activity className="h-3.5 w-3.5 text-indigo-600" />
          <span>{sessionReqCount} live requests captured</span>
          <span className="text-indigo-600">→ View Profiler</span>
        </button>
      </div>

      {/* Store Body */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-7 sm:px-6 space-y-7">
        {/* Editorial Hero */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 py-8 sm:px-10 text-white shadow-xl">
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-6">
            <div className="max-w-2xl space-y-2.5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-cyan-300 backdrop-blur">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Live Telemetry-Instrumented Storefront</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                Curated Hardware for Cloud Builders
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Shop normally—every browse, search, filter, cart edit, and order feeds directly into your{" "}
                <strong className="text-white">ServerlessPulse Profiler</strong> in real time. Try promo codes{" "}
                <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-cyan-300">SAVE10</code> or{" "}
                <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-cyan-300">CLOUD20</code>.
              </p>
            </div>
            <button
              onClick={() => handleOpenDetail(999999)}
              className="rounded-xl border border-amber-400/40 bg-amber-400/15 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-400/25 transition"
              title="Triggers a real 404 API failure for telemetry verification"
            >
              Test 404 Product Request
            </button>
          </div>
        </section>

        {/* Category Tabs & Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => handleCategoryChange(cat)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  selectedCategory === cat
                    ? "bg-indigo-600 text-white shadow-sm shadow-indigo-500/25"
                    : "bg-white border border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => {
                  setInStockOnly(e.target.checked);
                  fetchProducts({ inStock: e.target.checked });
                }}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>In Stock Only</span>
            </label>

            <select
              value={sortBy}
              onChange={(e) => handleSortChange(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              <option value="featured">Featured</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating">Highest Rated</option>
            </select>
          </div>
        </div>

        {/* Product Grid */}
        {loading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-80 rounded-2xl bg-slate-200/70 animate-pulse" />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="store-card rounded-2xl p-12 text-center text-sm text-slate-500">
            No products matched your search or filters.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {products.map((product) => (
              <div
                key={product.id}
                className="store-card rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-1"
              >
                <div
                  onClick={() => handleOpenDetail(product.id)}
                  className="relative h-48 w-full cursor-pointer overflow-hidden bg-slate-100"
                >
                  <img
                    src={product.image_url}
                    alt={product.name}
                    className="h-full w-full object-cover transition duration-300 hover:scale-105"
                  />
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleWishlist(product.id);
                    }}
                    className="absolute right-3 top-3 rounded-full bg-white/90 p-2 text-slate-600 shadow-sm hover:text-rose-500"
                    aria-label="Toggle wishlist"
                  >
                    <Heart
                      className={`h-4 w-4 ${
                        isInWishlist(product.id) ? "fill-rose-500 text-rose-500" : ""
                      }`}
                    />
                  </button>
                  <span className="absolute left-3 bottom-3 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-bold text-slate-800 shadow-sm">
                    {product.category}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between p-4 space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                      <span>{product.brand}</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {product.rating.toFixed(1)}
                      </span>
                    </div>
                    <h3
                      onClick={() => handleOpenDetail(product.id)}
                      className="mt-1.5 cursor-pointer text-sm font-bold text-slate-900 hover:text-indigo-600 line-clamp-2"
                    >
                      {product.name}
                    </h3>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    <div>
                      <div className="font-sans text-base font-extrabold text-slate-900">
                        {formatINR(product.price_usd)}
                      </div>
                      <div className="text-[11px] text-emerald-700 font-medium">
                        {product.stock > 0 ? `${product.stock} in stock` : "Out of stock"}
                      </div>
                    </div>
                    <button
                      onClick={() => handleAddToCart(product.id, 1)}
                      disabled={product.stock === 0}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-40 transition"
                    >
                      <ShoppingCart className="h-3.5 w-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Product Detail Modal */}
      {detailProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-2xl rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-200">
            <button
              onClick={() => setDetailProduct(null)}
              className="absolute right-4 top-4 rounded-full bg-white/90 p-2 text-slate-600 shadow hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="grid grid-cols-1 md:grid-cols-2">
              <img
                src={detailProduct.image_url}
                alt={detailProduct.name}
                className="h-64 md:h-full w-full object-cover"
              />
              <div className="p-6 space-y-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                    {detailProduct.brand} • {detailProduct.category}
                  </span>
                  <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                    {detailProduct.name}
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">
                    {detailProduct.description}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2">
                  <span className="font-sans text-2xl font-extrabold text-slate-900">
                    {formatINR(detailProduct.price_usd)}
                  </span>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                    {detailProduct.stock} available
                  </span>
                </div>
                <div className="flex gap-2.5 pt-2">
                  <button
                    onClick={() => handleAddToCart(detailProduct.id, 1)}
                    className="flex-1 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    Add to Cart
                  </button>
                  <button
                    onClick={() => handleToggleWishlist(detailProduct.id)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    {isInWishlist(detailProduct.id) ? "Wishlisted" : "Wishlist"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Drawers */}
      {drawer !== "none" && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-sm">
          <div className={`w-full ${drawer === "cart" ? "max-w-lg" : "max-w-md"} bg-white border-l border-slate-200 h-full flex flex-col shadow-2xl`}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-white">
              <h2 className="text-lg font-bold text-[#0F1111]">
                {drawer === "cart" && `Shopping Cart`}
                {drawer === "wishlist" && `Saved Wishlist (${wishlist.length})`}
                {drawer === "orders" && "Your Order History"}
                {drawer === "checkout" && "SmartCart Checkout"}
                {drawer === "auth" && (authMode === "login" ? "Sign In" : "Create Account")}
              </h2>
              <button
                onClick={() => setDrawer("none")}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className={`flex-1 overflow-y-auto ${drawer === "cart" ? "bg-[#EAEDED] p-4" : "p-6"} space-y-4`}>
              {drawer === "cart" && (
                <>
                  {cart.items.length === 0 ? (
                    <div className="rounded-lg bg-white p-8 text-center shadow-sm border border-slate-200 space-y-2">
                      <ShoppingCart className="mx-auto h-10 w-10 text-slate-300" />
                      <div className="text-base font-bold text-[#0F1111]">
                        Your SmartCart Basket is empty
                      </div>
                      <p className="text-xs text-[#565959]">
                        Explore products with Indian pricing and free delivery on orders over {formatINR(150)}.
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Amazon-style Free Delivery Banner */}
                      <div className="rounded-lg bg-white p-3.5 shadow-sm border border-slate-200">
                        {cart.subtotal_usd >= 150 ? (
                          <div className="flex items-start gap-2 text-xs">
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#067D62] mt-0.5" />
                            <div>
                              <span className="font-bold text-[#067D62]">
                                Your order is eligible for FREE Delivery.
                              </span>{" "}
                              <span className="text-[#565959]">
                                Choose this option at checkout.
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-1.5 text-xs">
                            <div className="text-[#0F1111]">
                              Add{" "}
                              <span className="font-bold text-[#B12704]">
                                {formatINR(150 - cart.subtotal_usd)}
                              </span>{" "}
                              of eligible items to your order for{" "}
                              <span className="font-bold text-[#067D62]">FREE Delivery</span>.
                            </div>
                            <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                              <div
                                className="h-full bg-[#067D62] rounded-full transition-all"
                                style={{ width: `${Math.min(100, (cart.subtotal_usd / 150) * 100)}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Amazon-style Cart Items Card */}
                      <div className="rounded-lg bg-white shadow-sm border border-slate-200 px-4 pt-3 pb-2">
                        <div className="flex items-center justify-between border-b border-slate-200 pb-2 text-xs text-[#565959]">
                          <span>{cart.item_count} {cart.item_count === 1 ? "item" : "items"} in basket</span>
                          <span>Price</span>
                        </div>

                        <div className="divide-y divide-slate-200">
                          {cart.items.map((item) => (
                            <div key={item.id} className="py-4 flex gap-3.5">
                              <img
                                src={item.product.image_url}
                                alt={item.product.name}
                                className="h-20 w-20 shrink-0 rounded-md border border-slate-200 object-cover bg-slate-50"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-start justify-between gap-2">
                                  <h3 className="text-sm font-semibold text-[#0F1111] leading-snug line-clamp-2">
                                    {item.product.name}
                                  </h3>
                                  <div className="shrink-0 text-right">
                                    <div className="text-sm font-bold text-[#0F1111] tabular-nums">
                                      {formatINR(item.product.price_usd * item.quantity)}
                                    </div>
                                    {item.quantity > 1 && (
                                      <div className="text-[10px] text-[#565959] tabular-nums">
                                        {formatINR(item.product.price_usd)} each
                                      </div>
                                    )}
                                  </div>
                                </div>

                                <div className="mt-1 space-y-0.5 text-[11px]">
                                  <div className="font-semibold text-[#007600]">In stock</div>
                                  <div className="text-[#565959]">
                                    Eligible for FREE Shipping
                                  </div>
                                  <div className="inline-flex items-center gap-1 rounded bg-[#232F3E] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                    <span>SmartCart</span>
                                    <span className="text-[#FF9900]">Fulfilled</span>
                                  </div>
                                </div>

                                <div className="mt-2.5 flex items-center gap-3 flex-wrap">
                                  <div className="inline-flex items-center rounded-full border-2 border-[#FCD200] bg-[#F0F2F2] px-1 py-0.5 shadow-sm">
                                    <button
                                      onClick={() => handleUpdateQty(item.id, item.quantity - 1)}
                                      className="h-6 w-6 rounded-full hover:bg-white text-sm font-bold text-[#0F1111] flex items-center justify-center"
                                      aria-label="Decrease quantity"
                                    >
                                      {item.quantity === 1 ? (
                                        <Trash2 className="h-3.5 w-3.5" />
                                      ) : (
                                        "−"
                                      )}
                                    </button>
                                    <span className="w-7 text-center text-xs font-bold text-[#0F1111] tabular-nums">
                                      {item.quantity}
                                    </span>
                                    <button
                                      onClick={() => handleUpdateQty(item.id, item.quantity + 1)}
                                      className="h-6 w-6 rounded-full hover:bg-white text-sm font-bold text-[#0F1111] flex items-center justify-center"
                                      aria-label="Increase quantity"
                                    >
                                      +
                                    </button>
                                  </div>

                                  <span className="text-slate-300">|</span>

                                  <button
                                    onClick={() => handleRemoveCart(item.id)}
                                    className="text-xs font-medium text-[#007185] hover:text-[#C7511F] hover:underline"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="border-t border-slate-200 pt-3 pb-1 text-right text-sm text-[#0F1111]">
                          Subtotal ({cart.item_count} {cart.item_count === 1 ? "item" : "items"}):{" "}
                          <span className="text-base font-extrabold tabular-nums">
                            {formatINR(cart.subtotal_usd)}
                          </span>
                        </div>
                      </div>

                      {/* Amazon-style Buy Box */}
                      <div className="rounded-lg bg-white p-4 shadow-sm border border-slate-200 space-y-3">
                        <div className="space-y-1 text-xs">
                          <div className="flex justify-between text-[#565959]">
                            <span>Items ({cart.item_count}):</span>
                            <span className="font-semibold text-[#0F1111] tabular-nums">
                              {formatINR(cart.subtotal_usd)}
                            </span>
                          </div>
                          <div className="flex justify-between text-[#565959]">
                            <span>Delivery (free over {formatINR(150)}):</span>
                            <span className="font-semibold text-[#067D62] tabular-nums">
                              {cart.shipping_usd === 0 ? "FREE" : formatINR(cart.shipping_usd)}
                            </span>
                          </div>
                          <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-[#0F1111]">
                            <span>Order Total:</span>
                            <span className="text-[#B12704] tabular-nums">
                              {formatINR(cart.total_usd)}
                            </span>
                          </div>
                        </div>

                        <label className="flex items-center gap-2 text-xs text-[#0F1111] cursor-pointer">
                          <input type="checkbox" className="rounded border-slate-300" />
                          <span>This order contains a gift</span>
                        </label>

                        <button
                          onClick={handleStartCheckout}
                          className="w-full rounded-full bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] px-4 py-2.5 text-sm font-semibold text-[#0F1111] shadow-sm transition"
                        >
                          Proceed to Buy
                        </button>
                      </div>
                    </>
                  )}
                </>
              )}

              {drawer === "wishlist" && (
                <>
                  {wishlist.length === 0 ? (
                    <div className="text-center py-12 text-sm text-slate-500">
                      No saved items yet.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {wishlist.map((w) => (
                        <div
                          key={w.id}
                          className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">
                              {w.product.name}
                            </div>
                            <div className="text-xs font-semibold text-[#B12704]">
                              {formatINR(w.product.price_usd)}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleAddToCart(w.product_id, 1)}
                              className="rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-semibold text-white"
                            >
                              Move to Cart
                            </button>
                            <button
                              onClick={() => handleToggleWishlist(w.product_id)}
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {drawer === "checkout" && (
                <>
                  {confirmedOrder ? (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 space-y-3 text-center">
                      <CheckCircle2 className="mx-auto h-11 w-11 text-emerald-600" />
                      <h3 className="text-base font-extrabold text-slate-900">
                        Order Confirmed: {confirmedOrder.order_number}
                      </h3>
                      <p className="text-xs text-slate-600">
                        Total charged:{" "}
                        <span className="font-bold text-emerald-700">
                          {formatINR(confirmedOrder.total_usd)}
                        </span>
                      </p>
                      <button
                        onClick={handleOpenOrders}
                        className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
                      >
                        View Order History
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handlePlaceOrder} className="space-y-4 text-xs">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={promoCode}
                          onChange={(e) => setPromoCode(e.target.value)}
                          placeholder="Promo code (try SAVE10)"
                          className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900"
                        />
                        <button
                          type="button"
                          onClick={handleApplyPromo}
                          className="rounded-xl bg-slate-900 px-3.5 py-2 font-semibold text-white"
                        >
                          Apply
                        </button>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Full Name</label>
                        <input
                          type="text"
                          required
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Shipping Address
                        </label>
                        <textarea
                          required
                          rows={2}
                          value={shippingAddress}
                          onChange={(e) => setShippingAddress(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Payment Method
                        </label>
                        <select
                          value={paymentMethod}
                          onChange={(e) => setPaymentMethod(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900"
                        >
                          <option value="card">Credit / Debit Card</option>
                          <option value="upi">Instant UPI</option>
                          <option value="netbanking">Net Banking</option>
                        </select>
                      </div>

                      <label className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={simulatePaymentFailure}
                          onChange={(e) => setSimulatePaymentFailure(e.target.checked)}
                        />
                        <span>Simulate payment decline (HTTP 402 telemetry test)</span>
                      </label>

                      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                        <div className="flex justify-between text-slate-600">
                          <span>Subtotal</span>
                          <span className="font-semibold text-slate-900 tabular-nums">
                            {formatINR(cart.subtotal_usd)}
                          </span>
                        </div>
                        {promoPreview && promoPreview.discount_usd > 0 && (
                          <div className="flex justify-between text-emerald-600 font-semibold">
                            <span>Promo ({promoPreview.promo_applied})</span>
                            <span className="tabular-nums">
                              -{formatINR(promoPreview.discount_usd)}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between text-slate-600">
                          <span>Delivery</span>
                          <span className="font-semibold text-[#067D62] tabular-nums">
                            {cart.shipping_usd === 0 ? "FREE" : formatINR(cart.shipping_usd)}
                          </span>
                        </div>
                        <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                          <span>Order Total</span>
                          <span className="text-[#B12704] tabular-nums">
                            {formatINR(promoPreview?.total_usd ?? cart.total_usd)}
                          </span>
                        </div>
                      </div>

                      <button
                        type="submit"
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white hover:bg-indigo-700"
                      >
                        <CreditCard className="h-4 w-4" />
                        <span>Place Order</span>
                      </button>
                    </form>
                  )}
                </>
              )}

              {drawer === "orders" && (
                <>
                  {orders.length === 0 ? (
                    <div className="text-center py-12 text-sm text-slate-500">
                      No orders placed in this session yet.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {orders.map((ord) => (
                        <div
                          key={ord.id}
                          className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 font-mono font-bold text-indigo-600">
                              <Package className="h-3.5 w-3.5" />
                              {ord.order_number}
                            </span>
                            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 capitalize">
                              {ord.status}
                            </span>
                          </div>
                          <div className="text-slate-600">
                            {ord.items.map((it) => `${it.quantity}× ${it.product_name}`).join(", ")}
                          </div>
                          <div className="flex justify-between pt-2 border-t border-slate-200 text-slate-500">
                            <span>{new Date(ord.created_at).toLocaleString()}</span>
                            <span className="font-bold text-[#B12704] tabular-nums">
                              {formatINR(ord.total_usd)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {drawer === "auth" && (
                <div className="space-y-4 text-xs">
                  <div className="flex gap-2">
                    <button
                      onClick={() => setAuthMode("login")}
                      className={`flex-1 rounded-xl py-2 font-semibold ${
                        authMode === "login"
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      onClick={() => setAuthMode("register")}
                      className={`flex-1 rounded-xl py-2 font-semibold ${
                        authMode === "register"
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      Register
                    </button>
                  </div>

                  <form onSubmit={handleAuthSubmit} className="space-y-3">
                    {authMode === "register" && (
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Full Name
                        </label>
                        <input
                          type="text"
                          required
                          value={authName}
                          onChange={(e) => setAuthName(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Email</label>
                      <input
                        type="email"
                        required
                        value={authEmail}
                        onChange={(e) => setAuthEmail(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Password</label>
                      <input
                        type="password"
                        required
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 font-bold text-white"
                    >
                      {authMode === "login" ? "Sign In" : "Create Account"}
                    </button>
                  </form>

                  <div className="border-t border-slate-200 pt-3 space-y-2">
                    <div className="text-slate-500">Quick Demo Customer:</div>
                    <button
                      type="button"
                      onClick={handleDemoCustomerLogin}
                      className="w-full rounded-xl border border-indigo-200 bg-indigo-50 py-2.5 font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      Sign In as Demo Customer (customer@smartcart.local)
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
