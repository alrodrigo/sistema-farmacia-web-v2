import { useState, useMemo, useEffect } from 'react';
import { useAuthStore } from '@/stores/authStore';
import { toast } from '@/stores/toastStore';
import { confirmDialog } from '@/stores/confirmModalStore';
import { useQuoteRequests, useUpdateQuoteMutation } from '../hooks/useQuotes';
import { useReceiptSignedUrl } from '../hooks/useOnlineOrders';
import { bsToCents, centsToBsInput, formatBs } from '../hooks/useStoreMarketing';
import type { QuoteRequest } from '@/features/storefront/types/ecommerce.types';

type QuoteFilterStatus = QuoteRequest['status'] | 'all';

const QUOTE_STATUS_CONFIG: Record<
    QuoteRequest['status'],
    { label: string; bg: string; text: string; icon: string }
> = {
    pending: {
        label: 'Pendiente',
        bg: 'bg-amber-500/15 border-amber-500/40',
        text: 'text-amber-700 font-bold',
        icon: 'pending_actions',
    },
    quoted: {
        label: 'Cotizada',
        bg: 'bg-blue-500/10 border-blue-500/30',
        text: 'text-blue-700 font-bold',
        icon: 'request_quote',
    },
    contacted: {
        label: 'Contactada',
        bg: 'bg-emerald-500/10 border-emerald-500/30',
        text: 'text-emerald-700 font-bold',
        icon: 'mark_chat_read',
    },
    dismissed: {
        label: 'Descartada',
        bg: 'bg-rose-500/10 border-rose-500/30',
        text: 'text-rose-700 font-bold',
        icon: 'cancel',
    },
};

function formatDateTime(isoString: string): string {
    try {
        return new Date(isoString).toLocaleDateString('es-BO', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    } catch {
        return isoString;
    }
}

function getCleanBoliviaPhone(phone: string): string {
    const digits = (phone || '').replace(/\D/g, '');
    if (digits.startsWith('591')) {
        return digits.slice(3);
    }
    return digits;
}

export default function QuoteInbox() {
    const { user } = useAuthStore();

    // Filtros
    const [selectedStatus, setSelectedStatus] = useState<QuoteFilterStatus>('pending');
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedQuoteId, setSelectedQuoteId] = useState<string | null>(null);

    // Visor de receta ampliada
    const [isPrescriptionZoomOpen, setIsPrescriptionZoomOpen] = useState(false);

    // Formulario de cotización
    const [quotedBs, setQuotedBs] = useState('');
    const [adminNotes, setAdminNotes] = useState('');

    // Queries & Mutations
    const {
        data: allQuotes = [],
        isLoading,
        isFetching,
        refetch,
    } = useQuoteRequests(selectedStatus);
    const updateMutation = useUpdateQuoteMutation();

    // Filtrado en memoria por búsqueda
    const quotes = useMemo(() => {
        const term = searchTerm.trim().toLowerCase();
        if (!term) return allQuotes;
        return allQuotes.filter(
            (q) =>
                q.customer_name.toLowerCase().includes(term) ||
                q.customer_phone.toLowerCase().includes(term) ||
                (q.notes && q.notes.toLowerCase().includes(term))
        );
    }, [allQuotes, searchTerm]);

    // Solicitud seleccionada
    const selectedQuote = useMemo(() => {
        if (!selectedQuoteId && quotes.length > 0) {
            return quotes[0];
        }
        return quotes.find((q) => q.id === selectedQuoteId) || null;
    }, [quotes, selectedQuoteId]);

    // Sincronizar campos del formulario al cambiar de solicitud
    useEffect(() => {
        if (selectedQuote) {
            setQuotedBs(
                selectedQuote.quoted_total_cents > 0
                    ? centsToBsInput(selectedQuote.quoted_total_cents)
                    : ''
            );
            setAdminNotes(selectedQuote.admin_notes || '');
        } else {
            setQuotedBs('');
            setAdminNotes('');
        }
    }, [selectedQuote?.id]);

    // Carga perezosa de URL firmada para la foto de la receta en el bucket privado 'order-attachments'
    const {
        data: prescriptionSignedUrl,
        isLoading: isLoadingPrescription,
        isError: isPrescriptionError,
    } = useReceiptSignedUrl(selectedQuote?.prescription_image_url);

    const pendingCount = useMemo(
        () => allQuotes.filter((q) => q.status === 'pending').length,
        [allQuotes]
    );

    const quotedCents = bsToCents(quotedBs);

    // Guardar cotización (status -> 'quoted')
    const handleSaveQuote = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedQuote) return;

        const num = Number(quotedBs);
        if (!Number.isFinite(num) || num <= 0) {
            toast.warning('Ingresa un monto cotizado válido mayor a Bs 0.00.');
            return;
        }

        updateMutation.mutate({
            id: selectedQuote.id,
            updates: {
                status: 'quoted',
                quoted_total_cents: bsToCents(num),
                admin_notes: adminNotes.trim() || undefined,
                attended_by: user?.id,
            },
        });
    };

    // Descartar solicitud
    const handleDismiss = async () => {
        if (!selectedQuote) return;
        const ok = await confirmDialog({
            title: '¿Descartar solicitud de receta?',
            message: `La solicitud de ${selectedQuote.customer_name} pasará a estado "Descartada".`,
            confirmText: 'Sí, descartar',
            cancelText: 'Cancelar',
            type: 'danger',
        });
        if (!ok) return;

        updateMutation.mutate({
            id: selectedQuote.id,
            updates: {
                status: 'dismissed',
                quoted_total_cents: selectedQuote.quoted_total_cents || 0,
                admin_notes: adminNotes.trim() || 'Solicitud descartada por farmacia',
                attended_by: user?.id,
            },
        });
    };

    // Enlace dinámico a WhatsApp con el monto cotizado
    const whatsappQuoteUrl = useMemo(() => {
        if (!selectedQuote) return '';
        const phone = getCleanBoliviaPhone(selectedQuote.customer_phone);
        const totalLabel = quotedCents > 0 ? formatBs(quotedCents) : 'por confirmar';
        const notesSection = adminNotes.trim()
            ? `\n\n*Detalle / Observaciones:*\n${adminNotes.trim()}`
            : '';

        const text = encodeURIComponent(
            `Hola ${selectedQuote.customer_name}, te saludamos de la Farmacia.\n` +
                `Hemos revisado la receta médica que nos enviaste.\n\n` +
                `*Total cotizado:* ${totalLabel}${notesSection}\n\n` +
                `¿Deseas que confirmemos tu pedido para envío a domicilio o retiro en sucursal?`
        );
        return `https://wa.me/591${phone}?text=${text}`;
    }, [selectedQuote, quotedCents, adminNotes]);

    const handleWhatsappClick = () => {
        if (!selectedQuote) return;
        // Si tiene monto válido y aún no estaba marcada como contactada, actualizar estado
        if (selectedQuote.status !== 'contacted' && quotedCents > 0) {
            updateMutation.mutate({
                id: selectedQuote.id,
                updates: {
                    status: 'contacted',
                    quoted_total_cents: quotedCents,
                    admin_notes: adminNotes.trim() || undefined,
                    attended_by: user?.id,
                },
            });
        }
    };

    return (
        <div className="h-[calc(100vh-4rem)] flex flex-col bg-background text-on-surface overflow-hidden">
            {/* BARRA SUPERIOR */}
            <div className="border-b border-surface-container bg-surface-container-lowest px-6 py-4 flex flex-wrap items-center justify-between gap-4 shrink-0 shadow-xs">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-xs">
                        <span className="material-symbols-outlined text-[24px]">prescriptions</span>
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <h1 className="text-base font-black text-on-surface tracking-tight">
                                Cotizaciones de Recetas Médicas
                            </h1>
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary">
                                E-Commerce
                            </span>
                        </div>
                        <p className="text-xs text-secondary">
                            Revisión de recetas enviadas desde la tienda web, cálculo en Bs y respuesta por WhatsApp
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={() => refetch()}
                    disabled={isFetching}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-surface-container hover:bg-surface-container-low text-xs font-semibold text-secondary transition-all cursor-pointer"
                >
                    <span className={`material-symbols-outlined text-[16px] ${isFetching ? 'animate-spin' : ''}`}>
                        refresh
                    </span>
                    <span>{isFetching ? 'Actualizando...' : 'Refrescar'}</span>
                </button>
            </div>

            {/* CONTENIDO PRINCIPAL: MAESTRO - DETALLE */}
            <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
                {/* PANEL MAESTRO (IZQUIERDA) */}
                <div className="w-full lg:w-[400px] border-r border-surface-container bg-surface-container-lowest flex flex-col shrink-0 overflow-hidden">
                    {/* Pestañas de estado */}
                    <div className="p-3 border-b border-surface-container space-y-2.5">
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                            {(
                                [
                                    { key: 'pending', label: 'Pendientes', icon: 'pending_actions', activeBg: 'bg-amber-500 text-white' },
                                    { key: 'quoted', label: 'Cotizadas', icon: 'request_quote', activeBg: 'bg-primary text-white' },
                                    { key: 'contacted', label: 'Contactadas', icon: 'mark_chat_read', activeBg: 'bg-emerald-600 text-white' },
                                    { key: 'dismissed', label: 'Descartadas', icon: 'cancel', activeBg: 'bg-rose-600 text-white' },
                                    { key: 'all', label: 'Todas', icon: 'list_alt', activeBg: 'bg-slate-700 text-white' },
                                ] as const
                            ).map((tab) => (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={() => setSelectedStatus(tab.key)}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                                        selectedStatus === tab.key
                                            ? `${tab.activeBg} shadow-xs`
                                            : 'bg-surface-container-low text-secondary hover:text-on-surface'
                                    }`}
                                >
                                    <span className="material-symbols-outlined text-[15px]">{tab.icon}</span>
                                    <span>{tab.label}</span>
                                    {tab.key === 'pending' && pendingCount > 0 && (
                                        <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                                    )}
                                </button>
                            ))}
                        </div>

                        {/* Buscador */}
                        <div className="relative">
                            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-secondary text-[18px]">
                                search
                            </span>
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Buscar por paciente, teléfono o nota..."
                                className="w-full pl-9 pr-3 py-2 bg-surface-container-low rounded-xl border border-surface-container text-xs placeholder:text-secondary focus:outline-none focus:border-primary"
                            />
                        </div>
                    </div>

                    {/* Lista de solicitudes */}
                    <div className="flex-1 overflow-y-auto divide-y divide-surface-container">
                        {isLoading ? (
                            <div className="p-10 text-center text-secondary space-y-2">
                                <span className="material-symbols-outlined text-3xl animate-spin text-primary">
                                    progress_activity
                                </span>
                                <p className="text-xs">Cargando solicitudes de receta...</p>
                            </div>
                        ) : quotes.length === 0 ? (
                            <div className="p-10 text-center text-secondary space-y-2">
                                <span className="material-symbols-outlined text-4xl text-secondary/40">
                                    prescriptions
                                </span>
                                <p className="text-xs font-bold text-on-surface">
                                    No hay solicitudes en esta categoría
                                </p>
                                <p className="text-[11px]">
                                    Las recetas médicas que suban los clientes desde la tienda aparecerán aquí.
                                </p>
                            </div>
                        ) : (
                            quotes.map((q) => {
                                const isSelected = selectedQuote?.id === q.id;
                                const cfg = QUOTE_STATUS_CONFIG[q.status];
                                return (
                                    <button
                                        key={q.id}
                                        type="button"
                                        onClick={() => setSelectedQuoteId(q.id)}
                                        className={`w-full text-left p-4 transition-all cursor-pointer space-y-1.5 ${
                                            isSelected
                                                ? 'bg-primary/8 border-l-4 border-primary'
                                                : 'hover:bg-surface-container-low/70'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-black text-on-surface truncate">
                                                {q.customer_name}
                                            </span>
                                            <span
                                                className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border shrink-0 ${cfg.bg} ${cfg.text}`}
                                            >
                                                <span className="material-symbols-outlined text-[12px]">
                                                    {cfg.icon}
                                                </span>
                                                <span>{cfg.label}</span>
                                            </span>
                                        </div>

                                        <div className="flex items-center justify-between text-[11px] text-secondary">
                                            <span className="font-mono flex items-center gap-1">
                                                <span className="material-symbols-outlined text-[13px]">call</span>
                                                {q.customer_phone}
                                            </span>
                                            {q.quoted_total_cents > 0 && (
                                                <span className="font-black text-primary">
                                                    {formatBs(q.quoted_total_cents)}
                                                </span>
                                            )}
                                        </div>

                                        {q.notes && (
                                            <p className="text-[11px] text-secondary line-clamp-1 italic">
                                                "{q.notes}"
                                            </p>
                                        )}

                                        <p className="text-[10px] text-secondary/80">
                                            {formatDateTime(q.created_at)}
                                        </p>
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* PANEL DETALLE (DERECHA) */}
                <div className="flex-1 overflow-y-auto p-6 bg-background">
                    {!selectedQuote ? (
                        <div className="h-full flex flex-col items-center justify-center text-center text-secondary space-y-2">
                            <span className="material-symbols-outlined text-5xl text-secondary/30">
                                clinical_notes
                            </span>
                            <p className="text-sm font-bold text-on-surface">
                                Selecciona una solicitud de receta
                            </p>
                            <p className="text-xs max-w-sm">
                                Haz clic en cualquier elemento de la lista izquierda para revisar la receta médica, cotizar en Bolivianos y responder por WhatsApp.
                            </p>
                        </div>
                    ) : (
                        <div className="max-w-4xl mx-auto space-y-5">
                            {/* CABECERA DEL DETALLE */}
                            <div className="bg-surface-container-lowest p-6 rounded-3xl border border-surface-container shadow-xs space-y-4">
                                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-surface-container pb-4">
                                    <div>
                                        <div className="flex items-center gap-2.5">
                                            <h2 className="text-lg font-black text-on-surface">
                                                {selectedQuote.customer_name}
                                            </h2>
                                            <span
                                                className={`inline-flex items-center gap-1 text-[11px] px-3 py-1 rounded-full border ${
                                                    QUOTE_STATUS_CONFIG[selectedQuote.status].bg
                                                } ${QUOTE_STATUS_CONFIG[selectedQuote.status].text}`}
                                            >
                                                <span className="material-symbols-outlined text-[14px]">
                                                    {QUOTE_STATUS_CONFIG[selectedQuote.status].icon}
                                                </span>
                                                <span>{QUOTE_STATUS_CONFIG[selectedQuote.status].label}</span>
                                            </span>
                                        </div>
                                        <p className="text-xs text-secondary mt-0.5 flex items-center gap-3">
                                            <span>Recibida el {formatDateTime(selectedQuote.created_at)}</span>
                                            <span className="font-mono font-bold text-on-surface">
                                                Tel: {selectedQuote.customer_phone}
                                            </span>
                                        </p>
                                    </div>

                                    {selectedQuote.status !== 'dismissed' && (
                                        <button
                                            type="button"
                                            onClick={handleDismiss}
                                            disabled={updateMutation.isPending}
                                            className="px-3.5 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold transition-all disabled:opacity-50 cursor-pointer"
                                        >
                                            Descartar Solicitud
                                        </button>
                                    )}
                                </div>

                                {selectedQuote.notes && (
                                    <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container text-xs space-y-1">
                                        <span className="text-[10px] font-black uppercase tracking-wider text-secondary block">
                                            Notas / Indicaciones del Paciente
                                        </span>
                                        <p className="text-on-surface leading-relaxed">
                                            {selectedQuote.notes}
                                        </p>
                                    </div>
                                )}
                            </div>

                            {/* VISOR DE RECETA MÉDICA (BUCKET PRIVADO order-attachments) */}
                            <div className="bg-surface-container-lowest p-6 rounded-3xl border border-surface-container shadow-xs space-y-4">
                                <div className="flex items-center justify-between border-b border-surface-container pb-3">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                                            <span className="material-symbols-outlined text-[18px]">medication</span>
                                        </div>
                                        <div>
                                            <h3 className="text-xs font-black uppercase tracking-wider text-on-surface">
                                                Fotografía de la Receta Médica
                                            </h3>
                                            <p className="text-[11px] text-secondary">
                                                Acceso temporal firmado sobre almacenamiento privado (order-attachments)
                                            </p>
                                        </div>
                                    </div>

                                    {prescriptionSignedUrl && (
                                        <button
                                            type="button"
                                            onClick={() => setIsPrescriptionZoomOpen(true)}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-surface-container hover:bg-surface-container-low text-xs font-bold text-primary transition-all cursor-pointer"
                                        >
                                            <span className="material-symbols-outlined text-[15px]">zoom_in</span>
                                            <span>Ampliar Receta</span>
                                        </button>
                                    )}
                                </div>

                                {selectedQuote.prescription_image_url ? (
                                    isLoadingPrescription ? (
                                        <div className="p-8 text-center text-secondary space-y-2">
                                            <span className="material-symbols-outlined text-2xl animate-spin text-primary">
                                                progress_activity
                                            </span>
                                            <p className="text-xs">Generando enlace seguro para visualizar la receta...</p>
                                        </div>
                                    ) : isPrescriptionError || !prescriptionSignedUrl ? (
                                        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                                            No se pudo cargar la imagen de la receta médica. Intenta refrescar.
                                        </div>
                                    ) : (
                                        <div className="flex flex-col md:flex-row items-center gap-4 p-3 bg-surface-container-low rounded-2xl border border-surface-container">
                                            <div
                                                onClick={() => setIsPrescriptionZoomOpen(true)}
                                                className="w-full md:w-56 h-56 rounded-xl overflow-hidden bg-black/5 border border-surface-container shrink-0 flex items-center justify-center cursor-pointer group relative shadow-inner"
                                            >
                                                <img
                                                    src={prescriptionSignedUrl}
                                                    alt="Receta médica adjunta"
                                                    className="w-full h-full object-contain transition-transform group-hover:scale-105"
                                                />
                                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity font-bold text-xs gap-1">
                                                    <span className="material-symbols-outlined text-sm">fullscreen</span>
                                                    <span>Ampliar</span>
                                                </div>
                                            </div>

                                            <div className="space-y-2 text-xs flex-1">
                                                <p className="font-bold text-on-surface">
                                                    Receta lista para lectura farmacéutica
                                                </p>
                                                <p className="text-[11px] text-secondary leading-relaxed">
                                                    Verifica dosis, concentración y stock disponible en tu inventario antes de cotizar al paciente.
                                                </p>
                                                <a
                                                    href={prescriptionSignedUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline font-bold pt-1"
                                                >
                                                    <span>Abrir receta en pestaña nueva</span>
                                                    <span className="material-symbols-outlined text-[13px]">open_in_new</span>
                                                </a>
                                            </div>
                                        </div>
                                    )
                                ) : (
                                    <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container text-xs text-secondary text-center">
                                        El cliente envió la solicitud únicamente con notas de texto (sin fotografía adjunta).
                                    </div>
                                )}
                            </div>

                            {/* FORMULARIO DE COTIZACIÓN Y RESPUESTA WHATSAPP */}
                            <form
                                onSubmit={handleSaveQuote}
                                className="bg-surface-container-lowest p-6 rounded-3xl border border-surface-container shadow-xs space-y-4"
                            >
                                <div className="flex items-center gap-2.5 border-b border-surface-container pb-3">
                                    <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                                        <span className="material-symbols-outlined text-[18px]">payments</span>
                                    </div>
                                    <div>
                                        <h3 className="text-xs font-black uppercase tracking-wider text-on-surface">
                                            Cotización & Respuesta al Cliente
                                        </h3>
                                        <p className="text-[11px] text-secondary">
                                            Calcula el importe total en Bolivianos y envíalo directamente por WhatsApp.
                                        </p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
                                    <div className="md:col-span-4 space-y-1.5">
                                        <label className="font-bold text-on-surface block">
                                            Monto Cotizado (Bs) *
                                        </label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            min="0.01"
                                            value={quotedBs}
                                            onChange={(e) => setQuotedBs(e.target.value)}
                                            placeholder="Ej. 145.50"
                                            className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-low border border-surface-container text-sm font-mono font-black text-primary focus:outline-none focus:border-primary"
                                            required
                                        />
                                        <p className="text-[10px] text-secondary">
                                            Se guardará como: <strong>{quotedCents} centavos</strong>
                                        </p>
                                    </div>

                                    <div className="md:col-span-8 space-y-1.5">
                                        <label className="font-bold text-on-surface block">
                                            Notas / Desglose para el Paciente (opcional)
                                        </label>
                                        <textarea
                                            rows={3}
                                            value={adminNotes}
                                            onChange={(e) => setAdminNotes(e.target.value)}
                                            placeholder="Ej. Incluye Amoxicilina 500mg x 21 comp. (Bs 65.00) y Paracetamol 500mg x 10 comp. (Bs 15.00). Disponible para entrega inmediata."
                                            className="w-full p-3 rounded-xl bg-surface-container-low border border-surface-container text-xs focus:outline-none focus:border-primary resize-none"
                                        />
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-surface-container">
                                    <button
                                        type="submit"
                                        disabled={updateMutation.isPending}
                                        className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-bold shadow-sm transition-all disabled:opacity-50 cursor-pointer"
                                    >
                                        <span className="material-symbols-outlined text-[16px]">save</span>
                                        <span>
                                            {updateMutation.isPending ? 'Guardando...' : 'Guardar Cotización'}
                                        </span>
                                    </button>

                                    <a
                                        href={whatsappQuoteUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={handleWhatsappClick}
                                        className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-md shadow-emerald-600/20 transition-all active:scale-95"
                                    >
                                        <span className="material-symbols-outlined text-[16px]">chat</span>
                                        <span>
                                            Enviar por WhatsApp ({quotedCents > 0 ? formatBs(quotedCents) : 'Sin monto'})
                                        </span>
                                    </a>
                                </div>
                            </form>
                        </div>
                    )}
                </div>
            </div>

            {/* MODAL DE ZOOM PARA RECETA MÉDICA */}
            {isPrescriptionZoomOpen && prescriptionSignedUrl && (
                <div
                    onClick={() => setIsPrescriptionZoomOpen(false)}
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-modal-backdrop"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="bg-surface-container-lowest max-w-3xl w-full rounded-3xl p-4 border border-surface-container shadow-2xl space-y-3 relative"
                    >
                        <div className="flex items-center justify-between border-b border-surface-container pb-2">
                            <div className="flex items-center gap-2">
                                <span className="material-symbols-outlined text-primary text-[20px]">prescriptions</span>
                                <h4 className="text-xs font-bold text-on-surface">
                                    Receta Médica — {selectedQuote?.customer_name}
                                </h4>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsPrescriptionZoomOpen(false)}
                                className="w-8 h-8 rounded-full bg-surface-container-low hover:bg-surface-container flex items-center justify-center text-secondary hover:text-on-surface cursor-pointer"
                            >
                                <span className="material-symbols-outlined text-sm">close</span>
                            </button>
                        </div>

                        <div className="max-h-[78vh] overflow-auto flex items-center justify-center bg-black/5 rounded-2xl p-2">
                            <img
                                src={prescriptionSignedUrl}
                                alt="Receta médica ampliada"
                                className="max-w-full max-h-[74vh] object-contain rounded-xl shadow-md"
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
