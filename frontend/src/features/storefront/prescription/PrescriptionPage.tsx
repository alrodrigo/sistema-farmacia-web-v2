import { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/authStore';
import { submitQuoteRequest } from '../services/storefrontService';
import { toast } from '@/stores/toastStore';

export default function PrescriptionPage() {
    const { user } = useAuthStore();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [customerName, setCustomerName] = useState(
        () => (user?.user_metadata?.full_name as string) || ''
    );
    const [customerPhone, setCustomerPhone] = useState('');
    const [notes, setNotes] = useState('');
    const [prescriptionFile, setPrescriptionFile] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [submitted, setSubmitted] = useState(false);

    const mutation = useMutation({
        mutationFn: submitQuoteRequest,
        onSuccess: () => {
            setSubmitted(true);
            toast.success('Receta enviada correctamente. Te responderemos por WhatsApp.');
        },
        onError: (err: any) => {
            toast.error(err.message || 'Error al enviar tu receta médica.');
        },
    });

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            toast.error('Por favor adjunta una fotografía válida (JPG, PNG, WEBP).');
            return;
        }
        if (file.size > 8 * 1024 * 1024) {
            toast.warning('La imagen supera los 8 MB.');
            return;
        }
        setPrescriptionFile(file);
        const reader = new FileReader();
        reader.onload = () => setPreviewUrl(reader.result as string);
        reader.readAsDataURL(file);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!customerName.trim()) {
            toast.warning('Ingresa tu nombre completo.');
            return;
        }
        if (customerPhone.replace(/\D/g, '').length < 8) {
            toast.warning('Ingresa un número de WhatsApp válido de Bolivia (8 dígitos).');
            return;
        }
        if (!prescriptionFile && !notes.trim()) {
            toast.warning('Sube una fotografía de tu receta o escribe los medicamentos que necesitas.');
            return;
        }

        mutation.mutate({
            customerName,
            customerPhone,
            notes,
            prescriptionFile,
        });
    };

    if (submitted) {
        return (
            <div className="max-w-xl mx-auto px-3 sm:px-6 py-10 sm:py-12">
                <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#00684A]/25 p-7 sm:p-9 text-center space-y-4 shadow-sm">
                    <div className="w-16 h-16 rounded-2xl bg-[#E7F4EF] text-[#00684A] flex items-center justify-center mx-auto">
                        <span className="material-symbols-outlined text-4xl">mark_chat_read</span>
                    </div>
                    <h1 className="font-display text-xl font-bold text-[#10201B]">
                        Receta recibida
                    </h1>
                    <p className="text-xs sm:text-sm text-[#4B6059] leading-relaxed">
                        Nuestro equipo farmacéutico revisará tu receta médica y te enviará la cotización exacta con disponibilidad y opciones a tu WhatsApp{' '}
                        <strong className="font-mono text-[#10201B]">({customerPhone})</strong>.
                    </p>
                    <div className="pt-2 flex flex-wrap justify-center gap-3">
                        <Link
                            to="/"
                            className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-xl bg-[#00684A] hover:bg-[#00523A] text-white text-xs sm:text-sm font-semibold transition-colors"
                        >
                            Volver a la tienda
                        </Link>
                        <button
                            type="button"
                            onClick={() => {
                                setSubmitted(false);
                                setPrescriptionFile(null);
                                setPreviewUrl(null);
                                setNotes('');
                            }}
                            className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-xl border border-[#DCE5E1] hover:bg-[#F6F9F8] text-[#10201B] text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
                        >
                            Enviar otra receta
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-3xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5">
            <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#DCE5E1] p-5 sm:p-8 shadow-2xs space-y-6">
                <div className="flex items-start gap-3.5 sm:gap-4 border-b border-[#DCE5E1]/70 pb-5">
                    <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#E7F4EF] text-[#00684A] flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[24px]">prescriptions</span>
                    </div>
                    <div>
                        <h1 className="font-display text-lg sm:text-xl font-bold text-[#10201B] tracking-tight">
                            Cotizar receta médica
                        </h1>
                        <p className="text-xs sm:text-sm text-[#4B6059] mt-1 leading-relaxed">
                            Sube una fotografía legible de tu receta. Un farmacéutico verificará el stock y te enviará el presupuesto en Bolivianos por WhatsApp.
                        </p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1">
                            <label className="font-semibold text-[#10201B] block">
                                Tu nombre completo *
                            </label>
                            <input
                                type="text"
                                value={customerName}
                                onChange={(e) => setCustomerName(e.target.value)}
                                placeholder="Ej. Lucía Quispe"
                                autoComplete="name"
                                className="w-full h-11 px-3.5 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] text-sm sm:text-xs text-[#10201B] focus:bg-white focus:outline-none focus:border-[#00684A]"
                                required
                            />
                        </div>
                        <div className="space-y-1">
                            <label className="font-semibold text-[#10201B] block">
                                Número de WhatsApp *
                            </label>
                            <input
                                type="tel"
                                value={customerPhone}
                                onChange={(e) => setCustomerPhone(e.target.value)}
                                placeholder="Ej. 71234567"
                                autoComplete="tel"
                                className="w-full h-11 px-3.5 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] font-mono text-sm sm:text-xs text-[#10201B] focus:bg-white focus:outline-none focus:border-[#00684A]"
                                required
                            />
                        </div>
                    </div>

                    {/* SUBIDA DE FOTO DE RECETA */}
                    <div className="space-y-2">
                        <label className="font-semibold text-[#10201B] block">
                            Fotografía de la receta médica (recomendado)
                        </label>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={handleFileChange}
                            className="hidden"
                        />

                        {previewUrl ? (
                            <div className="p-4 rounded-2xl bg-[#E7F4EF] border border-[#00684A]/25 flex flex-col sm:flex-row items-center justify-between gap-4">
                                <div className="flex items-center gap-3.5 min-w-0 w-full sm:w-auto">
                                    <img
                                        src={previewUrl}
                                        alt="Receta adjunta"
                                        className="w-20 h-20 object-contain rounded-xl bg-white border border-[#DCE5E1] p-1 shrink-0"
                                    />
                                    <div className="min-w-0">
                                        <p className="font-semibold text-[#10201B] truncate">
                                            {prescriptionFile?.name}
                                        </p>
                                        <p className="text-[11px] text-[#00684A]">
                                            Receta lista para enviar de forma confidencial
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-xl bg-white border border-[#DCE5E1] text-[#10201B] font-semibold cursor-pointer hover:bg-[#F6F9F8]"
                                >
                                    Cambiar foto
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="w-full p-6 sm:p-8 border-2 border-dashed border-[#DCE5E1] hover:border-[#00684A] rounded-2xl flex flex-col items-center justify-center gap-2 text-[#4B6059] hover:bg-[#E7F4EF]/40 transition-colors cursor-pointer"
                            >
                                <span className="material-symbols-outlined text-3xl text-[#00684A]">
                                    add_a_photo
                                </span>
                                <span className="font-semibold text-[#10201B] text-center">
                                    Toca aquí para tomar foto o subir imagen de tu receta
                                </span>
                                <span className="text-[11px] text-[#4B6059] text-center">
                                    Tu receta se guarda en almacenamiento privado solo visible por nuestros farmacéuticos.
                                </span>
                            </button>
                        )}
                    </div>

                    <div className="space-y-1">
                        <label className="font-semibold text-[#10201B] block">
                            Notas adicionales o lista de medicamentos (opcional)
                        </label>
                        <textarea
                            rows={3}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Ej. Prefiero medicamentos originales o genéricos, necesito entrega en Sopocachi..."
                            className="w-full p-3.5 rounded-xl bg-[#F6F9F8] border border-[#DCE5E1] text-sm sm:text-xs text-[#10201B] focus:bg-white focus:outline-none focus:border-[#00684A] resize-none"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={mutation.isPending}
                        className="w-full min-h-[48px] py-3.5 rounded-xl bg-[#00684A] hover:bg-[#00523A] text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                    >
                        <span className={`material-symbols-outlined text-[18px] ${mutation.isPending ? 'animate-spin' : ''}`}>
                            {mutation.isPending ? 'progress_activity' : 'send'}
                        </span>
                        <span>
                            {mutation.isPending ? 'Enviando receta...' : 'Enviar receta para cotización'}
                        </span>
                    </button>
                </form>
            </div>
        </div>
    );
}
