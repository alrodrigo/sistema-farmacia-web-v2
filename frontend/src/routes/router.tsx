import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, useLocation } from 'react-router-dom';
import MainLayout from '../components/layout/MainLayout';
import { useAuthStore } from '@/stores/authStore';
import { useHasPermission } from '@/features/backoffice/users/hooks/usePermissions';
import { useAllRolePermissions } from '@/features/backoffice/users/hooks/useUsers';
import { RouterErrorBoundary } from '@/components/common/GlobalErrorBoundary';
import { PageLoader } from '@/components/common/PageLoader';

// Code Splitting por Rutas: Carga bajo demanda mediante React.lazy()
const Login = lazy(() => import('../features/auth/components/Login'));
const DashboardPage = lazy(() => import('@/features/backoffice/dashboard/components/DashboardPage'));
const PosPage = lazy(() => import('@/features/backoffice/pos/components/PosPage'));
const ProductsPage = lazy(() => import('@/features/backoffice/products/components/ProductsPage'));
const CategoriesPage = lazy(() => import('@/features/backoffice/categories/components/CategoriesPage'));
const SuppliersPage = lazy(() => import('@/features/backoffice/suppliers/components/SuppliersPage'));
const ReportsPage = lazy(() => import('@/features/backoffice/reports/components/ReportsPage'));
const UsersPage = lazy(() => import('@/features/backoffice/users/components/UsersPage'));
const SettingsPage = lazy(() => import('@/features/backoffice/settings/components/SettingsPage'));
const OrderInbox = lazy(() => import('@/features/backoffice/store-admin/components/OrderInbox'));
const StoreMarketingPage = lazy(() => import('@/features/backoffice/store-admin/components/StoreMarketingPage'));
const QuoteInbox = lazy(() => import('@/features/backoffice/store-admin/components/QuoteInbox'));

// Storefront Público (sin autenticación)
const StorefrontLayout = lazy(() => import('@/features/storefront/home/StorefrontLayout'));
const StorefrontHomePage = lazy(() => import('@/features/storefront/home/HomePage'));
const StorefrontCatalogPage = lazy(() => import('@/features/storefront/catalog/CatalogPage'));
const StorefrontCartPage = lazy(() => import('@/features/storefront/cart/CartPage'));
const StorefrontCheckoutPage = lazy(() => import('@/features/storefront/checkout/CheckoutPage'));
const StorefrontPrescriptionPage = lazy(() => import('@/features/storefront/prescription/PrescriptionPage'));
const CustomerLoginPage = lazy(() =>
    import('@/features/storefront/auth/CustomerAuthPages').then((m) => ({ default: m.CustomerLoginPage }))
);
const CustomerRegisterPage = lazy(() =>
    import('@/features/storefront/auth/CustomerAuthPages').then((m) => ({ default: m.CustomerRegisterPage }))
);
const MyOrdersPage = lazy(() => import('@/features/storefront/auth/MyOrdersPage'));

// Componente para la ruta raíz ("/") que redirige inteligentemente al primer módulo autorizado
function IndexRedirect() {
    const { role } = useAuthStore();
    const { isLoading } = useAllRolePermissions();
    const canViewDashboard = useHasPermission('dashboard:view');
    const canAccessPos = useHasPermission('pos:access');
    const canViewOrders = useHasPermission('ecommerce:view_orders');
    const canManageBanners = useHasPermission('ecommerce:manage_banners');
    const canManageQuotes = useHasPermission('ecommerce:quotes');
    const canViewInventory = useHasPermission('inventory:view');
    const canViewCategories = useHasPermission('categories:view');
    const canViewSuppliers = useHasPermission('suppliers:view');
    const canViewReports = useHasPermission('reports:view');
    const canViewUsers = useHasPermission('users:view');
    const canViewSettings = useHasPermission('settings:view');

    if (isLoading) {
        return (
            <div className="h-full w-full flex items-center justify-center p-12 text-on-surface">
                <span className="material-symbols-outlined animate-spin text-primary text-3xl">progress_activity</span>
            </div>
        );
    }

    if (canViewDashboard) return <Navigate to="/admin/dashboard" replace />;
    if (canAccessPos) return <Navigate to="/admin/pos" replace />;
    if (canViewOrders) return <Navigate to="/admin/orders" replace />;
    if (canManageBanners) return <Navigate to="/admin/store-marketing" replace />;
    if (canManageQuotes) return <Navigate to="/admin/quotes" replace />;
    if (canViewInventory) return <Navigate to="/admin/inventory" replace />;
    if (canViewCategories) return <Navigate to="/admin/categories" replace />;
    if (canViewSuppliers) return <Navigate to="/admin/suppliers" replace />;
    if (canViewReports) return <Navigate to="/admin/reports" replace />;
    if (canViewUsers) return <Navigate to="/admin/users" replace />;
    if (canViewSettings) return <Navigate to="/admin/settings" replace />;

    return (
        <div className="p-8 max-w-md mx-auto text-center mt-12">
            <h2 className="text-lg font-bold text-on-surface">Sin módulos autorizados</h2>
            <p className="text-xs text-secondary mt-1">
                Tu rol ({role || 'sin rol'}) no tiene permisos asignados para visualizar módulos del sistema. Consulta con el Administrador.
            </p>
        </div>
    );
}

// ProtectedRoute con verificación de autenticación y permisos RBAC dinámicos
type ProtectedRouteProps = {
    children: React.ReactNode;
    requiredPermission?: string;
    allowedRoles?: string[];
};

function ProtectedRoute({ children, requiredPermission, allowedRoles }: ProtectedRouteProps) {
    const { user, role, isLoading } = useAuthStore();
    const { isLoading: isLoadingPerms } = useAllRolePermissions();
    const hasPerm = useHasPermission(requiredPermission || '');

    if (isLoading || (requiredPermission && isLoadingPerms)) {
        return (
            <div className="h-screen w-full flex items-center justify-center bg-background text-on-surface">
                <div className="flex flex-col items-center gap-3">
                    <span className="material-symbols-outlined animate-spin text-primary text-3xl">progress_activity</span>
                    <span className="text-sm text-secondary font-medium">Verificando credenciales...</span>
                </div>
            </div>
        );
    }

    if (!user) return <Navigate to="/admin/login" replace />;

    // Si tiene un permiso requerido específico (RBAC Dinámico)
    if (requiredPermission && !hasPerm) {
        return <Navigate to="/" replace />;
    }

    // Compatibilidad retroactiva si aún se definen allowedRoles
    if (allowedRoles && allowedRoles.length > 0) {
        const userRole = (role || '').toLowerCase().trim();
        const matchesRole = allowedRoles.some((allowed) => {
            const normalized = allowed.toLowerCase().trim();
            return userRole === normalized || userRole.includes(normalized);
        });

        if (!matchesRole) {
            return <Navigate to="/" replace />;
        }
    }

    return <>{children}</>;
}

// Guarda de autenticación para clientes del Storefront (/tienda/checkout, /tienda/mis-pedidos)
function CustomerProtectedRoute({ children }: { children: React.ReactNode }) {
    const { user, isLoading } = useAuthStore();
    const location = useLocation();

    if (isLoading) {
        return <PageLoader title="Verificando sesión..." />;
    }

    if (!user) {
        return (
            <Navigate
                to={`/login?redirect=${encodeURIComponent(location.pathname)}`}
                replace
            />
        );
    }

    return <>{children}</>;
}

export const router = createBrowserRouter([
    {
        path: '/',
        element: (
            <Suspense fallback={<PageLoader title="Cargando Farmacia Digital..." />}>
                <StorefrontLayout />
            </Suspense>
        ),
        errorElement: <RouterErrorBoundary />,
        children: [
            { index: true, element: <StorefrontHomePage /> },
            { path: 'catalogo', element: <StorefrontCatalogPage /> },
            { path: 'carrito', element: <StorefrontCartPage /> },
            { path: 'receta', element: <StorefrontPrescriptionPage /> },
            { path: 'login', element: <CustomerLoginPage /> },
            { path: 'registro', element: <CustomerRegisterPage /> },
            {
                path: 'checkout',
                element: (
                    <CustomerProtectedRoute>
                        <StorefrontCheckoutPage />
                    </CustomerProtectedRoute>
                ),
            },
            {
                path: 'mis-pedidos',
                element: (
                    <CustomerProtectedRoute>
                        <MyOrdersPage />
                    </CustomerProtectedRoute>
                ),
            },
        ],
    },
    {
        path: '/admin/login',
        element: (
            <Suspense fallback={<PageLoader title="Iniciando acceso..." />}>
                <Login />
            </Suspense>
        ),
        errorElement: <RouterErrorBoundary />,
    },
    {
        path: '/admin',
        element: (
            <ProtectedRoute>
                <MainLayout />
            </ProtectedRoute>
        ),
        errorElement: <RouterErrorBoundary />,
        children: [
            { index: true, element: <IndexRedirect /> },
            {
                path: 'dashboard',
                element: (
                    <ProtectedRoute requiredPermission="dashboard:view">
                        <DashboardPage />
                    </ProtectedRoute>
                ),
            },
            {
                path: 'pos',
                element: (
                    <ProtectedRoute requiredPermission="pos:access">
                        <PosPage />
                    </ProtectedRoute>
                ),
            },
            {
                path: 'orders',
                element: (
                    <ProtectedRoute requiredPermission="ecommerce:view_orders">
                        <OrderInbox />
                    </ProtectedRoute>
                ),
            },
            {
                path: 'store-marketing',
                element: (
                    <ProtectedRoute requiredPermission="ecommerce:manage_banners">
                        <StoreMarketingPage />
                    </ProtectedRoute>
                ),
            },
            {
                path: 'quotes',
                element: (
                    <ProtectedRoute requiredPermission="ecommerce:quotes">
                        <QuoteInbox />
                    </ProtectedRoute>
                ),
            },
            {
                path: 'inventory',
                element: (
                    <ProtectedRoute requiredPermission="inventory:view">
                        <ProductsPage />
                    </ProtectedRoute>
                ),
            },
            {
                path: 'products',
                element: (
                    <ProtectedRoute requiredPermission="inventory:view">
                        <ProductsPage />
                    </ProtectedRoute>
                ),
            },
            {
                path: 'categories',
                element: (
                    <ProtectedRoute requiredPermission="categories:view">
                        <CategoriesPage />
                    </ProtectedRoute>
                ),
            },
            {
                path: 'suppliers',
                element: (
                    <ProtectedRoute requiredPermission="suppliers:view">
                        <SuppliersPage />
                    </ProtectedRoute>
                ),
            },
            {
                path: 'reports',
                element: (
                    <ProtectedRoute requiredPermission="reports:view">
                        <ReportsPage />
                    </ProtectedRoute>
                ),
            },
            {
                path: 'users',
                element: (
                    <ProtectedRoute requiredPermission="users:view">
                        <UsersPage />
                    </ProtectedRoute>
                ),
            },
            {
                path: 'settings',
                element: (
                    <ProtectedRoute requiredPermission="settings:view">
                        <SettingsPage />
                    </ProtectedRoute>
                ),
            },
        ],
    },
]);
