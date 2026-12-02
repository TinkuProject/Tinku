'use client';

import {
    useState,
    useMemo,
    useCallback,
} from 'react';

import useSubscriptionPlans from '@/hooks/useSubscriptionPlans';

import { uploadImages } from '@/services/storageService';
import mediaService from '@/services/mediaService';

import Form from '@/components/Tinku/SubscriptionPlans/Form';
import Table from '@/components/Tinku/SubscriptionPlans/Table';

const UI = {
    primary: '#0077B6',
    primaryHover: '#005f92',
    danger: '#E11D48',
    border: '#E2E8F0',
};

export default function SubscriptionPlans() {
    const {
        plans,
        loadingList,
        isSubmitting,

        formData,

        handleChange,
        handleSubmit,

        handleEdit,
        handleDelete,
        handleToggleActive,

        editIndex,
        rowUpdatingId,
        errorMsg,
        message,
        showMessage,
        setShowMessage,

        loadPlans,
        resetForm,
    } = useSubscriptionPlans({
        onlyActive: false,
    });

    // =====================================================
    // UI STATE
    // =====================================================

    const [uploading, setUploading] =
        useState(false);

    const [preview, setPreview] =
        useState('');

    const [modalImage, setModalImage] =
        useState(null);

    const [selectedFile, setSelectedFile] =
        useState(null);

    const [removeExistingImage, setRemoveExistingImage] =
        useState(false);

    // =====================================================
    // SORT
    // =====================================================

    const sorted = useMemo(() => {
        return (plans || [])
            .slice()
            .sort(
                (a, b) =>
                    Number(b.id) -
                    Number(a.id)
            );
    }, [plans]);

    // =====================================================
    // HELPERS
    // =====================================================

    const indexById = useCallback(
        (id) => {
            return plans.findIndex(
                (x) =>
                    Number(x.id) ===
                    Number(id)
            );
        },
        [plans]
    );

    // =====================================================
    // EDIT
    // =====================================================

    const onEditById = useCallback(
        (id) => {
            const idx = indexById(id);

            if (idx < 0) return;

            handleEdit(idx);

            setSelectedFile(null);
            setRemoveExistingImage(false);

            const row = plans[idx];

            const image =
                row?.image_url ||
                row?.media?.[0]?.url ||
                '';

            setPreview(image);

            if (
                typeof window !==
                'undefined'
            ) {
                window.scrollTo({
                    top: 0,
                    behavior: 'smooth',
                });
            }
        },
        [
            indexById,
            handleEdit,
            plans,
        ]
    );

    // =====================================================
    // DELETE
    // =====================================================

    const onSoftDeleteById =
        useCallback(
            (id) => {
                const idx =
                    indexById(id);

                if (idx >= 0) {
                    const plan = plans[idx];
                    if (window.confirm(`¿Archivar el plan "${plan?.name || ''}"? Esta acción no se puede revertir desde este panel.`)) {
                        handleDelete(idx);
                    }
                }
            },
            [indexById, handleDelete, plans]
        );

    // =====================================================
    // TOGGLE
    // =====================================================

    const onToggleActiveById =
        useCallback(
            (id) => {
                const idx =
                    indexById(id);

                if (idx >= 0) {
                    handleToggleActive(
                        idx
                    );
                }
            },
            [
                indexById,
                handleToggleActive,
            ]
        );

    // =====================================================
    // IMAGE
    // =====================================================

    const onFileChange = useCallback(
        (e) => {
            const file =
                e.target.files?.[0];

            if (!file) return;

            setSelectedFile(file);
            setRemoveExistingImage(false);

            const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
            if (!allowedTypes.includes(file.type)) {
                setPreview('');
                alert('Formato no permitido. Usa JPG, PNG o WEBP.');
                e.target.value = '';
                return;
            }

            if (!file.size || file.size > 20 * 1024 * 1024) {
                setPreview('');
                alert('La imagen original debe tener contenido y no superar los 20 MB.');
                e.target.value = '';
                return;
            }

            const localPreview =
                URL.createObjectURL(file);

            setPreview(localPreview);
        },
        []
    );

    // =====================================================
    // CLEAR IMAGE
    // =====================================================

    const onClearImage =
        useCallback(() => {
            setPreview('');
            setSelectedFile(null);
            setRemoveExistingImage(true);
        }, []);

    // =====================================================
    // AFTER SUBMIT
    // =====================================================

    const handleAfterSubmit =
        useCallback(
            async (savedPlan) => {
                try {
                    const previousMedia = editIndex !== null
                        ? (plans[editIndex]?.media || [])
                        : [];

                    // =============================
                    // SUBIR IMAGEN DESPUÉS
                    // =============================

                    if (
                        editIndex !== null &&
                        selectedFile &&
                        savedPlan?.id
                    ) {
                        setUploading(true);

                        // =====================================
                        // ELIMINAR IMÁGENES ANTERIORES
                        // =====================================

               

                        // =====================================
                        // SUBIR NUEVA IMAGEN
                        // =====================================

                        const urls =
                            await uploadImages(
                                [selectedFile],
                                {
                                    entityType:
                                        'subscription',
                                    entityId:
                                        savedPlan.id,
                                    folder:
                                        'subscription-plans',
                                }
                            );

                        if (urls?.[0]) {
                            await Promise.all(
                                previousMedia
                                    .filter((item) => item?.id)
                                    .map((item) => mediaService.remove(item.id))
                            );
                        }
                    } else if (removeExistingImage && savedPlan?.id) {
                        await Promise.all(
                            previousMedia
                                .filter((item) => item?.id)
                                .map((item) => mediaService.remove(item.id))
                        );
                    }

                    await loadPlans();

                    resetForm();

                    setPreview('');

                    setSelectedFile(null);
                    setRemoveExistingImage(false);
                } catch (err) {
                    console.error(err);

                    alert(
                        err?.message ||
                        'Error al subir imagen'
                    );
                } finally {
                    setUploading(false);
                }
            },
            [
                selectedFile,
                removeExistingImage,
                editIndex,
                plans,
                loadPlans,
                resetForm,
            ]
        );

    // =====================================================
    // CANCEL
    // =====================================================

    const handleCancel =
        useCallback(() => {
            resetForm();

            setPreview('');

            setSelectedFile(null);
            setRemoveExistingImage(false);
        }, [resetForm]);

    // =====================================================
    // RENDER
    // =====================================================

    return (
        <div className="space-y-6">
            {errorMsg && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                    {errorMsg}
                </div>
            )}

            {showMessage && message && (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                    <span>{message}</span>
                    <button type="button" onClick={() => setShowMessage(false)} className="font-bold" aria-label="Cerrar mensaje">×</button>
                </div>
            )}
            <Form
                UI={UI}
                formData={formData}
                isSubmitting={
                    isSubmitting
                }
                uploading={uploading}
                editIndex={editIndex}
                handleChange={
                    handleChange
                }
                handleSubmit={(e) =>
                    handleSubmit(
                        e,
                        handleAfterSubmit,
                        selectedFile ? [selectedFile] : []
                    )
                }
                preview={preview}
                onFileChange={
                    onFileChange
                }
                onClearImage={
                    onClearImage
                }
                onPreviewClick={() =>
                    setModalImage(
                        preview ||
                        formData.image_url
                    )
                }
                onCancel={handleCancel}
            />

            <Table
                UI={UI}
                rows={sorted}
                loading={loadingList}
                onRefresh={loadPlans}
                onEditById={
                    onEditById
                }
                onSoftDeleteById={
                    onSoftDeleteById
                }
                onToggleActiveById={
                    onToggleActiveById
                }
                onImageClick={(url) =>
                    setModalImage(url)
                }
                rowUpdatingId={rowUpdatingId}
            />

            {modalImage && (
                <div
                    className="fixed inset-0 flex items-center justify-center z-50 backdrop-blur-sm"
                    style={{
                        background:
                            'radial-gradient(circle at 50% 40%, rgba(0,0,0,0.45), rgba(0,0,0,0.65) 60%, rgba(0,0,0,0.75))',
                    }}
                    onClick={() =>
                        setModalImage(
                            null
                        )
                    }
                >
                    <div
                        className="relative bg-white/90 p-4 rounded-2xl shadow-2xl"
                        onClick={(e) =>
                            e.stopPropagation()
                        }
                    >
                        <img
                            src={modalImage}
                            alt="Ampliación"
                            className="max-h-[85vh] max-w-[85vw] rounded-lg shadow-lg border border-slate-200"
                        />

                        <button
                            onClick={() =>
                                setModalImage(
                                    null
                                )
                            }
                            className="absolute top-3 right-3 bg-black/60 text-white rounded-full px-2 py-1 hover:bg-black/80 transition"
                        >
                            ✕
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
