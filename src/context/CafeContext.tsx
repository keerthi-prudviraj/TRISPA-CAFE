import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  auth,
  db,
  logOut,
  registerWithEmail,
  resetPasswordEmail,
  sendVerification,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase.ts';
import {
  claimMatchingStaffInvite,
  fetchCatalog,
  fetchStaffRole,
  fetchUserProfile,
  upsertUserProfile,
} from '../lib/firestoreService.ts';
import {
  INITIAL_BRANCHES,
  INITIAL_CATEGORIES,
  INITIAL_OFFERS,
  INITIAL_PRODUCTS,
  INITIAL_TABLES,
} from '../data/catalog.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';
import {
  BOOTSTRAP_OWNER_EMAIL,
  type Branch,
  type CafeTable,
  type CartItem,
  type Category,
  type LanguageCode,
  type Offer,
  type Product,
  type ProductAddon,
  type ProductVariant,
  type StaffPermission,
  type StaffRole,
  type UserProfile,
  type UserRole,
} from '../types/cafe.ts';

interface Toast {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface ActiveQrTable {
  branchId: string;
  tableId: string;
  tableNumber: string;
  qrVersion: number;
}

interface CafeContextValue {
  user: User | null;
  authReady: boolean;
  profile: UserProfile | null;
  staffRole: StaffRole | null;
  effectiveRole: UserRole;
  isOwner: boolean;
  isOwnerEmailUnverified: boolean;
  canAccessPortal: (portal: Exclude<UserRole, 'customer'>) => boolean;
  hasPermission: (permission: StaffPermission) => boolean;
  signIn: () => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  registerEmail: (fullName: string, email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  resetPassword: (email: string) => Promise<{ ok: boolean; error?: string }>;
  sendVerificationEmail: () => Promise<void>;
  reloadUserAuth: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  refreshProfile: () => Promise<void>;

  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  t: (key: string) => string;

  branches: Branch[];
  categories: Category[];
  products: Product[];
  tables: CafeTable[];
  offers: Offer[];
  catalogFromDb: boolean;
  reloadCatalog: () => Promise<void>;

  selectedBranchId: string;
  setSelectedBranchId: (id: string) => void;
  selectedBranch: Branch;

  activeQrTable: ActiveQrTable | null;
  setActiveQrTable: (table: ActiveQrTable | null) => void;

  cart: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  addToCart: (product: Product, variant?: ProductVariant, addons?: ProductAddon[], instructions?: string) => void;
  updateCartQty: (key: string, qty: number) => void;
  clearCart: () => void;
  cartCount: number;
  cartSubtotal: number;

  toasts: Toast[];
  pushToast: (message: string, tone?: Toast['tone']) => void;
  dismissToast: (id: string) => void;
}

const CafeContext = createContext<CafeContextValue | null>(null);

export function CafeProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [staffRole, setStaffRole] = useState<StaffRole | null>(null);

  const [language, setLanguageState] = useState<LanguageCode>(() => {
    const saved = localStorage.getItem('trispa_lang');
    return saved === 'te' || saved === 'hi' ? saved : 'en';
  });

  const [branches, setBranches] = useState<Branch[]>(INITIAL_BRANCHES);
  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [tables, setTables] = useState<CafeTable[]>(INITIAL_TABLES);
  const [offers, setOffers] = useState<Offer[]>(INITIAL_OFFERS);
  const [catalogFromDb, setCatalogFromDb] = useState(false);

  const [selectedBranchId, setSelectedBranchId] = useState<string>(INITIAL_BRANCHES[0].id);
  const [activeQrTable, setActiveQrTable] = useState<ActiveQrTable | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const pushToast = useCallback((message: string, tone: Toast['tone'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const setLanguage = useCallback((lang: LanguageCode) => {
    setLanguageState(lang);
    localStorage.setItem('trispa_lang', lang);
  }, []);

  const t = useCallback(
    (key: string) => TRANSLATIONS[language][key] || TRANSLATIONS.en[key] || key,
    [language],
  );

  const reloadCatalog = useCallback(async () => {
    const data = await fetchCatalog();
    if (data.branches.length > 0) {
      setBranches(data.branches);
      setCatalogFromDb(true);
    }
    if (data.categories.length > 0) setCategories(data.categories);
    if (data.products.length > 0) setProducts(data.products);
    if (data.tables.length > 0) setTables(data.tables);
    if (data.offers.length > 0) setOffers(data.offers);
  }, []);

  useEffect(() => {
    void reloadCatalog();
  }, [reloadCatalog]);

  const loadUserDetails = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setProfile(null);
      setStaffRole(null);
      return;
    }
    const now = new Date().toISOString();
    try {
      const existing = await fetchUserProfile(firebaseUser.uid);
      if (existing) {
        setProfile(existing);
      } else {
        const fresh: UserProfile = {
          uid: firebaseUser.uid,
          fullName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'TRISPA Guest',
          email: firebaseUser.email || '',
          loyaltyPoints: 50,
          preferredLanguage: 'en',
          acceptedTermsAt: now,
          deletionRequested: false,
          createdAt: now,
          updatedAt: now,
        };
        await upsertUserProfile(fresh);
        setProfile(fresh);
      }
    } catch {
      // Fallback profile in memory if offline or rules pending
      setProfile({
        uid: firebaseUser.uid,
        fullName: firebaseUser.displayName || 'TRISPA Guest',
        email: firebaseUser.email || '',
        loyaltyPoints: 0,
        preferredLanguage: 'en',
        createdAt: now,
        updatedAt: now,
      });
    }
    let roleDoc = await fetchStaffRole(firebaseUser.uid);
    if (!roleDoc && firebaseUser.email && firebaseUser.emailVerified) {
      roleDoc = await claimMatchingStaffInvite(
        firebaseUser.uid,
        firebaseUser.email,
        firebaseUser.displayName || '',
      );
    }
    setStaffRole(roleDoc);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      void loadUserDetails(firebaseUser);
    });
    return unsub;
  }, [loadUserDetails]);

  // Live listener so activating/deactivating staff revokes or grants access instantaneously
  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(
      doc(db, 'staffRoles', user.uid),
      (snap) => {
        if (snap.exists()) {
          setStaffRole(snap.data() as StaffRole);
        }
      },
      () => {},
    );
    return unsub;
  }, [user]);

  const reloadUserAuth = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return false;
    try {
      await current.reload();
      await current.getIdToken(true);
      setUser(auth.currentUser);
      await loadUserDetails(auth.currentUser);
      return Boolean(auth.currentUser?.emailVerified);
    } catch {
      return false;
    }
  }, [loadUserDetails]);

  const refreshProfile = useCallback(async () => {
    await loadUserDetails(user);
  }, [loadUserDetails, user]);

  const emailLower = (user?.email || '').trim().toLowerCase();
  const ownerEmailLower = BOOTSTRAP_OWNER_EMAIL.trim().toLowerCase();
  const isOwnerEmailUnverified = Boolean(user && !user.emailVerified && emailLower === ownerEmailLower);

  const isOwner = Boolean(
    user &&
      user.emailVerified &&
      (emailLower === ownerEmailLower || (staffRole?.active && staffRole.role === 'owner')),
  );

  const effectiveRole: UserRole = isOwner
    ? 'owner'
    : user?.emailVerified && staffRole?.active
      ? staffRole.role
      : 'customer';

  const canAccessPortal = useCallback(
    (portal: Exclude<UserRole, 'customer'>) => {
      if (isOwner) return true;
      if (!user?.emailVerified || !staffRole?.active) return false;
      if (staffRole.role === 'admin' && portal !== 'owner') return true;
      return staffRole.role === portal;
    },
    [isOwner, staffRole, user],
  );

  const hasPermission = useCallback(
    (permission: StaffPermission) => {
      if (isOwner) return true;
      if (!user?.emailVerified || !staffRole?.active) return false;
      if (staffRole.permissions && staffRole.permissions.length > 0) {
        return staffRole.permissions.includes(permission);
      }
      if (staffRole.role === 'admin') return true;
      return false;
    },
    [isOwner, staffRole, user],
  );

  const signIn = useCallback(async () => {
    try {
      await signInWithGoogle();
      pushToast('Signed in to TRISPA CAFÉ.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Sign-in was cancelled.', 'error');
    }
  }, [pushToast]);

  const formatAuthError = (err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('operation-not-allowed') || msg.includes('configuration-not-found')) {
      return 'Email/password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method → Email/Password). Use Google Sign-In or enable it there.';
    }
    if (msg.includes('email-already-in-use')) return 'An account with this email already exists.';
    if (msg.includes('invalid-credential') || msg.includes('wrong-password') || msg.includes('user-not-found')) {
      return 'Incorrect email or password.';
    }
    if (msg.includes('weak-password')) return 'Please choose a password with at least 6 characters.';
    return msg;
  };

  const signInEmail = useCallback(
    async (email: string, password: string) => {
      try {
        await signInWithEmail(email, password);
        pushToast('Signed in successfully.', 'success');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: formatAuthError(err) };
      }
    },
    [pushToast],
  );

  const registerEmail = useCallback(
    async (fullName: string, email: string, password: string) => {
      try {
        await registerWithEmail(fullName, email, password);
        pushToast('Account created. Check your inbox to verify your email address.', 'success');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: formatAuthError(err) };
      }
    },
    [pushToast],
  );

  const resetPassword = useCallback(
    async (email: string) => {
      try {
        await resetPasswordEmail(email);
        pushToast('Password reset link sent if an account exists for that email.', 'info');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: formatAuthError(err) };
      }
    },
    [pushToast],
  );

  const sendVerificationEmail = useCallback(async () => {
    try {
      await sendVerification();
      pushToast('Verification email sent. Check your inbox.', 'success');
    } catch (err) {
      pushToast(formatAuthError(err), 'error');
    }
  }, [pushToast]);

  const signOutUser = useCallback(async () => {
    await logOut();
    setCart([]);
    pushToast('You have been signed out.', 'info');
  }, [pushToast]);

  const selectedBranch = useMemo(
    () => branches.find((b) => b.id === selectedBranchId) || branches[0],
    [branches, selectedBranchId],
  );

  const addToCart = useCallback(
    (product: Product, variant?: ProductVariant, addons: ProductAddon[] = [], instructions = '') => {
      const addonKey = addons.map((a) => a.label).sort().join(',');
      const key = `${product.id}|${variant?.label || 'std'}|${addonKey}|${instructions.trim()}`;
      setCart((prev) => {
        const idx = prev.findIndex((i) => i.key === key);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = { ...updated[idx], qty: updated[idx].qty + 1 };
          return updated;
        }
        return [...prev, { key, product, qty: 1, variant, addons, instructions: instructions.trim() }];
      });
      pushToast(`Added ${product.name} to your bag.`, 'success');
    },
    [pushToast],
  );

  const updateCartQty = useCallback((key: string, qty: number) => {
    setCart((prev) =>
      qty <= 0 ? prev.filter((item) => item.key !== key) : prev.map((item) => (item.key === key ? { ...item, qty } : item)),
    );
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.qty, 0), [cart]);

  const cartSubtotal = useMemo(() => {
    return cart.reduce((sum, item) => {
      const discount = item.product.discountPercent ? 1 - item.product.discountPercent / 100 : 1;
      const base = Math.round(item.product.price * discount) + (item.variant?.priceDelta || 0);
      const addonSum = item.addons.reduce((a, b) => a + b.price, 0);
      return sum + (base + addonSum) * item.qty;
    }, 0);
  }, [cart]);

  const value: CafeContextValue = {
    user,
    authReady,
    profile,
    staffRole,
    effectiveRole,
    isOwner,
    isOwnerEmailUnverified,
    canAccessPortal,
    hasPermission,
    signIn,
    signInEmail,
    registerEmail,
    resetPassword,
    sendVerificationEmail,
    reloadUserAuth,
    signOutUser,
    refreshProfile,
    language,
    setLanguage,
    t,
    branches,
    categories,
    products,
    tables,
    offers,
    catalogFromDb,
    reloadCatalog,
    selectedBranchId,
    setSelectedBranchId,
    selectedBranch,
    activeQrTable,
    setActiveQrTable,
    cart,
    cartOpen,
    setCartOpen,
    addToCart,
    updateCartQty,
    clearCart,
    cartCount,
    cartSubtotal,
    toasts,
    pushToast,
    dismissToast,
  };

  return <CafeContext.Provider value={value}>{children}</CafeContext.Provider>;
}

export function useCafe() {
  const ctx = useContext(CafeContext);
  if (!ctx) throw new Error('useCafe must be used inside CafeProvider');
  return ctx;
}
