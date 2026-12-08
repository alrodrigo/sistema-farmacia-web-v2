import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { toast } from '@/stores/toastStore';

export function CustomerLoginPage() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const redirectTo = searchParams.get('redirect') || '/mis-pedidos';

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!email.trim() || !password) return;

        setLoading(true);
        try {
            const { error } = await supabase.auth.signInWithPassword({
                email: email.trim(),
                password,
            });
            if (error) throw error;
            toast.success('¡Bienvenido de nuevo!');
            navigate(redirectTo, { replace: true });
        } catch (err: any) {
            toast.error(err.message || 'Credenciales incorrectas.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="max-w-md mx-auto px-3 sm:px-4 py-8 sm:py-12">
            <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#DCE5E1] p-6 sm:p-8 shadow-xs space-y-6">
                <div className="text-center space-y-1.5">
                    <div className="w-12 h-12 rounded-xl bg-[#E7F4EF] text-[#00684A] flex items-center justify-center mx-auto">
                        <span className="material-symbols-outlined text-2xl">person</span>
                    </div>
                    <h1 className="font-display text-xl font-bold text-[#10201B]">
                        Ingresar a tu cuenta
                    </h1>
                    <p className="text-xs text-[#4B6059] leading-relaxed">
                        Inicia sesión para finalizar tu compra o consultar el estado de tus pedidos.
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                    <div className="space-y-1">
                        <label className="font-semibold text-[#10201B] block">
                            Correo electrónico *
                        </label>
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="tu@correo.com"
                            autoComplete="email"
                            className="w-full h-11 px-3.5 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] text-sm sm:text-xs text-[#10201B] focus:bg-white focus:outline-none focus:border-[#00684A]"
                            required
                        />
                    </div>

                    <div className="space-y-1">
                        <label className="font-semibold text-[#10201B] block">
                            Contraseña *
                        </label>
                        <div className="relative">
                            <input
                                type={showPassword ? 'text' : 'password'}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="••••••••"
                                autoComplete="current-password"
                                className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] text-sm sm:text-xs text-[#10201B] focus:bg-white focus:outline-none focus:border-[#00684A]"
                                required
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword((prev) => !prev)}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#4B6059] hover:text-[#10201B] cursor-pointer"
                                aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                            >
                                <span className="material-symbols-outlined text-[18px]">
                                    {showPassword ? 'visibility_off' : 'visibility'}
                                </span>
                            </button>
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full min-h-[46px] py-3 rounded-xl bg-[#00684A] hover:bg-[#00523A] text-white text-sm font-semibold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                    >
                        {loading ? 'Ingresando...' : 'Iniciar sesión'}
                    </button>
                </form>

                <div className="pt-4 border-t border-[#DCE5E1]/70 text-center text-xs text-[#4B6059]">
                    ¿Aún no tienes cuenta?{' '}
                    <Link
                        to={`/registro${redirectTo ? `?redirect=${encodeURIComponent(redirectTo)}` : ''}`}
                        className="text-[#00684A] font-semibold hover:underline underline-offset-2"
                    >
                        Regístrate gratis aquí
                    </Link>
                </div>
            </div>
        </div>
    );
}

export function CustomerRegisterPage() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const redirectTo = searchParams.get('redirect') || '/mis-pedidos';

    const [fullName, setFullName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!fullName.trim() || !email.trim() || password.length < 6) {
            toast.warning('Completa tu nombre, correo y una contraseña de al menos 6 caracteres.');
            return;
        }

        setLoading(true);
        try {
            const { data, error } = await supabase.auth.signUp({
                email: email.trim(),
                password,
                options: {
                    data: {
                        full_name: fullName.trim(),
                    },
                },
            });
            if (error) throw error;

            if (data.session) {
                toast.success('¡Cuenta creada exitosamente!');
                navigate(redirectTo, { replace: true });
            } else {
                toast.info(
                    'Cuenta registrada. Revisa tu correo para confirmar tu cuenta o inicia sesión.',
                    'Registro Completo'
                );
                navigate(`/login?redirect=${encodeURIComponent(redirectTo)}`);
            }
        } catch (err: any) {
            toast.error(err.message || 'No se pudo completar el registro.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="max-w-md mx-auto px-3 sm:px-4 py-8 sm:py-12">
            <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#DCE5E1] p-6 sm:p-8 shadow-xs space-y-6">
                <div className="text-center space-y-1.5">
                    <div className="w-12 h-12 rounded-xl bg-[#E7F4EF] text-[#00684A] flex items-center justify-center mx-auto">
                        <span className="material-symbols-outlined text-2xl">person_add</span>
                    </div>
                    <h1 className="font-display text-xl font-bold text-[#10201B]">
                        Crear cuenta de cliente
                    </h1>
                    <p className="text-xs text-[#4B6059] leading-relaxed">
                        Regístrate en segundos para realizar pedidos y hacer seguimiento en tiempo real.
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                    <div className="space-y-1">
                        <label className="font-semibold text-[#10201B] block">
                            Nombre completo *
                        </label>
                        <input
                            type="text"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder="Ej. Carlos Mamani"
                            autoComplete="name"
                            className="w-full h-11 px-3.5 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] text-sm sm:text-xs text-[#10201B] focus:bg-white focus:outline-none focus:border-[#00684A]"
                            required
                        />
                    </div>

                    <div className="space-y-1">
                        <label className="font-semibold text-[#10201B] block">
                            Correo electrónico *
                        </label>
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="tu@correo.com"
                            autoComplete="email"
                            className="w-full h-11 px-3.5 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] text-sm sm:text-xs text-[#10201B] focus:bg-white focus:outline-none focus:border-[#00684A]"
                            required
                        />
                    </div>

                    <div className="space-y-1">
                        <label className="font-semibold text-[#10201B] block">
                            Contraseña (mín. 6 caracteres) *
                        </label>
                        <div className="relative">
                            <input
                                type={showPassword ? 'text' : 'password'}
                                minLength={6}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="••••••••"
                                autoComplete="new-password"
                                className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] text-sm sm:text-xs text-[#10201B] focus:bg-white focus:outline-none focus:border-[#00684A]"
                                required
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword((prev) => !prev)}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#4B6059] hover:text-[#10201B] cursor-pointer"
                                aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                            >
                                <span className="material-symbols-outlined text-[18px]">
                                    {showPassword ? 'visibility_off' : 'visibility'}
                                </span>
                            </button>
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full min-h-[46px] py-3 rounded-xl bg-[#00684A] hover:bg-[#00523A] text-white text-sm font-semibold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                    >
                        {loading ? 'Creando cuenta...' : 'Registrarme'}
                    </button>
                </form>

                <div className="pt-4 border-t border-[#DCE5E1]/70 text-center text-xs text-[#4B6059]">
                    ¿Ya tienes una cuenta?{' '}
                    <Link
                        to={`/login${redirectTo ? `?redirect=${encodeURIComponent(redirectTo)}` : ''}`}
                        className="text-[#00684A] font-semibold hover:underline underline-offset-2"
                    >
                        Inicia sesión aquí
                    </Link>
                </div>
            </div>
        </div>
    );
}
