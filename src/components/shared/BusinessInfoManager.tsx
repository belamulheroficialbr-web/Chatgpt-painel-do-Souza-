import React, { useEffect, useState } from 'react';
import {
  Building2,
  Clock,
  Edit2,
  ExternalLink,
  FileText,
  Instagram,
  Link2,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Save,
  Share2,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../store/useAuth';
import { BusinessInfo, BusinessLinkItem } from '../../types/panel';
import { apiRequest } from '../../utils/apiClient';
import {
  BusinessInfoField,
  BusinessInfoListField,
  BusinessInfoScalarField,
  EMPTY_BUSINESS_INFO,
  normalizeBusinessInfo,
  validateBusinessFieldInput,
} from '../../utils/businessInfo';
import { ConfirmModal } from '../ui/ConfirmModal';

interface BusinessInfoManagerProps {
  initialInfo?: BusinessInfo;
  onUpdated?: (info: BusinessInfo) => void;
}

interface ScalarFieldMeta {
  key: BusinessInfoScalarField;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  multiline?: boolean;
  inputMode?: 'text' | 'tel' | 'url';
}

const SCALAR_FIELDS: ScalarFieldMeta[] = [
  {
    key: 'establishmentName',
    label: 'Nome do estabelecimento',
    description: 'Razão comercial exibida na página Informações.',
    icon: Building2,
    inputMode: 'text',
  },
  {
    key: 'fullAddress',
    label: 'Endereço completo',
    description: 'Logradouro, número, complemento, bairro, cidade, estado e CEP.',
    icon: MapPin,
    multiline: true,
    inputMode: 'text',
  },
  {
    key: 'phone',
    label: 'Telefone',
    description: 'Número comercial com DDD para contato telefônico.',
    icon: Phone,
    inputMode: 'tel',
  },
  {
    key: 'whatsapp',
    label: 'WhatsApp',
    description: 'Número de atendimento WhatsApp com DDD.',
    icon: MessageSquare,
    inputMode: 'tel',
  },
  {
    key: 'cnpj',
    label: 'CNPJ',
    description: 'Cadastro Nacional da Pessoa Jurídica (14 dígitos).',
    icon: FileText,
    inputMode: 'text',
  },
  {
    key: 'openingHours',
    label: 'Horários de funcionamento',
    description: 'Dias e horários oficiais de atendimento ao público.',
    icon: Clock,
    multiline: true,
    inputMode: 'text',
  },
  {
    key: 'instagram',
    label: 'Instagram',
    description: 'Informe o @usuario ou URL completa do perfil oficial.',
    icon: Instagram,
    inputMode: 'text',
  },
  {
    key: 'mapUrl',
    label: 'Localização no mapa',
    description: 'Link completo (https://...) do ponto exato no Google Maps ou mapa.',
    icon: MapPin,
    inputMode: 'url',
  },
];

type PendingModalState =
  | {
      kind: 'enter-scalar-edit';
      field: BusinessInfoScalarField;
      label: string;
    }
  | {
      kind: 'enter-list-edit';
      field: BusinessInfoListField;
      label: string;
      item?: BusinessLinkItem;
    }
  | {
      kind: 'save-scalar';
      field: BusinessInfoScalarField;
      label: string;
      cleanedValue: string;
    }
  | {
      kind: 'save-list';
      field: BusinessInfoListField;
      label: string;
      cleanedList: BusinessLinkItem[];
    }
  | {
      kind: 'delete-scalar';
      field: BusinessInfoScalarField;
      label: string;
    }
  | {
      kind: 'delete-list-item';
      field: BusinessInfoListField;
      label: string;
      item: BusinessLinkItem;
    }
  | {
      kind: 'delete-list-all';
      field: BusinessInfoListField;
      label: string;
    };

export function BusinessInfoManager({
  initialInfo,
  onUpdated,
}: BusinessInfoManagerProps) {
  const { user } = useAuth();
  const [info, setInfo] = useState<BusinessInfo>(() =>
    normalizeBusinessInfo(initialInfo || EMPTY_BUSINESS_INFO)
  );
  const [editingScalar, setEditingScalar] =
    useState<BusinessInfoScalarField | null>(null);
  const [scalarDraft, setScalarDraft] = useState('');

  // List field editing ('otherSocials' or 'links')
  const [editingListField, setEditingListField] =
    useState<BusinessInfoListField | null>(null);
  const [editingListItemId, setEditingListItemId] = useState<string | null>(null);
  const [linkLabelDraft, setLinkLabelDraft] = useState('');
  const [linkHandleDraft, setLinkHandleDraft] = useState('');
  const [linkUrlDraft, setLinkUrlDraft] = useState('');

  const [pendingModal, setPendingModal] = useState<PendingModalState | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);

  useEffect(() => {
    if (initialInfo) {
      setInfo(normalizeBusinessInfo(initialInfo));
    }
  }, [initialInfo]);

  if (user?.role !== 'admin') {
    return null;
  }

  const showFeedback = (type: 'ok' | 'err', msg: string) => {
    setFeedback({ type, msg });
  };

  const handleRequestScalarEdit = (meta: ScalarFieldMeta) => {
    setFeedback(null);
    setPendingModal({
      kind: 'enter-scalar-edit',
      field: meta.key,
      label: meta.label,
    });
  };

  const handleRequestListEdit = (
    field: BusinessInfoListField,
    label: string,
    item?: BusinessLinkItem
  ) => {
    setFeedback(null);
    setPendingModal({
      kind: 'enter-list-edit',
      field,
      label,
      item,
    });
  };

  const handleRequestScalarSave = (meta: ScalarFieldMeta) => {
    setFeedback(null);
    const validation = validateBusinessFieldInput(meta.key, scalarDraft);
    if (!validation.ok) {
      showFeedback('err', validation.error);
      return;
    }
    setPendingModal({
      kind: 'save-scalar',
      field: meta.key,
      label: meta.label,
      cleanedValue: String(validation.cleaned),
    });
  };

  const handleRequestListSave = (
    field: BusinessInfoListField,
    label: string
  ) => {
    setFeedback(null);
    const currentList = info[field];
    const nextItem: BusinessLinkItem = {
      id:
        editingListItemId ||
        `link_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      label: linkLabelDraft.trim(),
      ...(linkHandleDraft.trim()
        ? { handleOrSubtitle: linkHandleDraft.trim() }
        : {}),
      url: linkUrlDraft.trim(),
    };

    const candidateList = editingListItemId
      ? currentList.map((item) =>
          item.id === editingListItemId ? nextItem : item
        )
      : [...currentList, nextItem];

    const validation = validateBusinessFieldInput(field, candidateList);
    if (!validation.ok) {
      showFeedback('err', validation.error);
      return;
    }

    setPendingModal({
      kind: 'save-list',
      field,
      label,
      cleanedList: validation.cleaned as BusinessLinkItem[],
    });
  };

  const executeConfirmedAction = async () => {
    if (!pendingModal) return;
    const action = pendingModal;

    if (action.kind === 'enter-scalar-edit') {
      setEditingListField(null);
      setEditingListItemId(null);
      setEditingScalar(action.field);
      setScalarDraft(info[action.field] || '');
      setPendingModal(null);
      return;
    }

    if (action.kind === 'enter-list-edit') {
      setEditingScalar(null);
      setEditingListField(action.field);
      if (action.item) {
        setEditingListItemId(action.item.id);
        setLinkLabelDraft(action.item.label);
        setLinkHandleDraft(action.item.handleOrSubtitle || '');
        setLinkUrlDraft(action.item.url);
      } else {
        setEditingListItemId(null);
        setLinkLabelDraft('');
        setLinkHandleDraft('');
        setLinkUrlDraft('');
      }
      setPendingModal(null);
      return;
    }

    setBusy(true);

    if (action.kind === 'save-scalar') {
      const res = await apiRequest<{ businessInfo: BusinessInfo }>(
        '/api/admin/business-info',
        {
          method: 'PATCH',
          body: JSON.stringify({
            field: action.field,
            value: action.cleanedValue,
          }),
        }
      );
      setBusy(false);
      setPendingModal(null);
      if (!res.ok || !res.data?.businessInfo) {
        showFeedback(
          'err',
          res.error || `Erro ao salvar "${action.label}".`
        );
        return;
      }
      const next = normalizeBusinessInfo(res.data.businessInfo);
      setInfo(next);
      setEditingScalar(null);
      setScalarDraft('');
      onUpdated?.(next);
      showFeedback('ok', `"${action.label}" salvo e publicado com sucesso.`);
      return;
    }

    if (action.kind === 'save-list') {
      const res = await apiRequest<{ businessInfo: BusinessInfo }>(
        '/api/admin/business-info',
        {
          method: 'PATCH',
          body: JSON.stringify({
            field: action.field,
            value: action.cleanedList,
          }),
        }
      );
      setBusy(false);
      setPendingModal(null);
      if (!res.ok || !res.data?.businessInfo) {
        showFeedback(
          'err',
          res.error || `Erro ao salvar "${action.label}".`
        );
        return;
      }
      const next = normalizeBusinessInfo(res.data.businessInfo);
      setInfo(next);
      setEditingListField(null);
      setEditingListItemId(null);
      setLinkLabelDraft('');
      setLinkHandleDraft('');
      setLinkUrlDraft('');
      onUpdated?.(next);
      showFeedback('ok', `"${action.label}" atualizado com sucesso.`);
      return;
    }

    if (action.kind === 'delete-scalar') {
      const res = await apiRequest<{ businessInfo: BusinessInfo }>(
        `/api/admin/business-info/${encodeURIComponent(action.field)}`,
        { method: 'DELETE' }
      );
      setBusy(false);
      setPendingModal(null);
      if (!res.ok || !res.data?.businessInfo) {
        showFeedback(
          'err',
          res.error || `Erro ao excluir "${action.label}".`
        );
        return;
      }
      const next = normalizeBusinessInfo(res.data.businessInfo);
      setInfo(next);
      if (editingScalar === action.field) {
        setEditingScalar(null);
        setScalarDraft('');
      }
      onUpdated?.(next);
      showFeedback('ok', `"${action.label}" excluído com sucesso.`);
      return;
    }

    if (action.kind === 'delete-list-item') {
      const res = await apiRequest<{ businessInfo: BusinessInfo }>(
        `/api/admin/business-info/${encodeURIComponent(
          action.field
        )}?itemId=${encodeURIComponent(action.item.id)}`,
        { method: 'DELETE' }
      );
      setBusy(false);
      setPendingModal(null);
      if (!res.ok || !res.data?.businessInfo) {
        showFeedback(
          'err',
          res.error || `Erro ao excluir item de "${action.label}".`
        );
        return;
      }
      const next = normalizeBusinessInfo(res.data.businessInfo);
      setInfo(next);
      if (editingListItemId === action.item.id) {
        setEditingListField(null);
        setEditingListItemId(null);
      }
      onUpdated?.(next);
      showFeedback(
        'ok',
        `"${action.item.label}" removido de ${action.label}.`
      );
      return;
    }

    if (action.kind === 'delete-list-all') {
      const res = await apiRequest<{ businessInfo: BusinessInfo }>(
        `/api/admin/business-info/${encodeURIComponent(action.field)}`,
        { method: 'DELETE' }
      );
      setBusy(false);
      setPendingModal(null);
      if (!res.ok || !res.data?.businessInfo) {
        showFeedback(
          'err',
          res.error || `Erro ao limpar "${action.label}".`
        );
        return;
      }
      const next = normalizeBusinessInfo(res.data.businessInfo);
      setInfo(next);
      if (editingListField === action.field) {
        setEditingListField(null);
        setEditingListItemId(null);
      }
      onUpdated?.(next);
      showFeedback('ok', `Todos os registros de "${action.label}" foram excluídos.`);
    }
  };

  const modalCopy = (() => {
    if (!pendingModal) {
      return {
        title: '',
        description: '',
        confirmLabel: 'Confirmar',
        danger: false,
      };
    }
    switch (pendingModal.kind) {
      case 'enter-scalar-edit':
        return {
          title: 'Confirmar Início da Edição',
          description: `Deseja habilitar o modo de edição para "${pendingModal.label}"? Nenhuma alteração será aplicada até que você salve e confirme.`,
          confirmLabel: 'Entrar na Edição',
          danger: false,
        };
      case 'enter-list-edit':
        return {
          title: 'Confirmar Início da Edição',
          description: pendingModal.item
            ? `Deseja editar o item "${pendingModal.item.label}" em "${pendingModal.label}"?`
            : `Deseja adicionar um novo item em "${pendingModal.label}"?`,
          confirmLabel: 'Entrar na Edição',
          danger: false,
        };
      case 'save-scalar':
      case 'save-list':
        return {
          title: 'Confirmar Salvamento',
          description: `Deseja salvar e publicar esta alteração em "${pendingModal.label}" na página Informações?`,
          confirmLabel: 'Confirmar e Salvar',
          danger: false,
        };
      case 'delete-scalar':
        return {
          title: 'Confirmar Exclusão',
          description: `Deseja excluir permanentemente o conteúdo de "${pendingModal.label}"? O campo ficará vazio até novo cadastro administrativo.`,
          confirmLabel: 'Excluir Informação',
          danger: true,
        };
      case 'delete-list-item':
        return {
          title: 'Confirmar Exclusão de Item',
          description: `Deseja remover "${pendingModal.item.label}" de "${pendingModal.label}"?`,
          confirmLabel: 'Excluir Item',
          danger: true,
        };
      case 'delete-list-all':
        return {
          title: 'Confirmar Exclusão Completa',
          description: `Deseja remover todos os itens cadastrados em "${pendingModal.label}"?`,
          confirmLabel: 'Excluir Todos',
          danger: true,
        };
    }
  })();

  const renderListSection = (
    field: BusinessInfoListField,
    title: string,
    subtitle: string,
    Icon: React.ComponentType<{ className?: string }>,
    labelCaption: string,
    handleCaption: string
  ) => {
    const items = info[field];
    const isEditingThisList = editingListField === field;

    return (
      <div className="ps-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Icon className="w-4 h-4 text-[#E6C567] mt-1 shrink-0" />
            <div>
              <h3 className="text-sm font-semibold text-[#F4EFE6]">{title}</h3>
              <p className="text-xs text-[#8D877D]">{subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleRequestListEdit(field, title)}
              className="ps-outline-button min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 text-[#E6C567]" />
              <span>Adicionar</span>
            </button>
            {items.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setPendingModal({
                    kind: 'delete-list-all',
                    field,
                    label: title,
                  })
                }
                className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Excluir Todos</span>
              </button>
            )}
          </div>
        </div>

        {isEditingThisList && (
          <div className="rounded-xl bg-[#090B0F] border border-[#D4AF37]/30 p-4 space-y-3">
            <div className="text-xs font-semibold text-[#F8E49D]">
              {editingListItemId ? `Editando item de ${title}` : `Novo item em ${title}`}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-[#D5CFC4]">{labelCaption}</span>
                <input
                  type="text"
                  value={linkLabelDraft}
                  onChange={(e) => setLinkLabelDraft(e.target.value)}
                  className="w-full ps-input rounded-xl px-3 py-2 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-[#D5CFC4]">{handleCaption}</span>
                <input
                  type="text"
                  value={linkHandleDraft}
                  onChange={(e) => setLinkHandleDraft(e.target.value)}
                  className="w-full ps-input rounded-xl px-3 py-2 text-sm"
                />
              </label>
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs text-[#D5CFC4]">URL oficial (https://...)</span>
                <input
                  type="url"
                  value={linkUrlDraft}
                  onChange={(e) => setLinkUrlDraft(e.target.value)}
                  className="w-full ps-input rounded-xl px-3 py-2 text-sm font-mono"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setEditingListField(null);
                  setEditingListItemId(null);
                  setFeedback(null);
                }}
                className="ps-outline-button min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancelar</span>
              </button>
              <button
                type="button"
                onClick={() => handleRequestListSave(field, title)}
                className="ps-gold-button min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Salvar</span>
              </button>
            </div>
          </div>
        )}

        {items.length === 0 ? (
          <div className="text-xs text-[#8D877D] italic py-2">
            Nenhum registro cadastrado.
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#090B0F] border border-white/[0.06] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#F4EFE6] truncate">
                    {item.label}
                    {item.handleOrSubtitle ? (
                      <span className="text-xs text-[#E6C567] ml-2 font-mono">
                        {item.handleOrSubtitle}
                      </span>
                    ) : null}
                  </div>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-[#A8A296] hover:text-[#F8E49D] inline-flex items-center gap-1 truncate max-w-full"
                  >
                    <span className="truncate">{item.url}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleRequestListEdit(field, title, item)}
                    className="ps-outline-button min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-[#E6C567]" />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingModal({
                        kind: 'delete-list-item',
                        field,
                        label: title,
                        item,
                      })
                    }
                    className="min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="ps-surface rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#E6C567] shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-base sm:text-lg font-semibold text-[#F4EFE6]">
              Gerenciamento de Informações Comerciais (ADM)
            </h2>
            <p className="text-xs text-[#A8A296] mt-0.5">
              Todas as operações exigem confirmação antes de editar, salvar ou excluir. Campos vazios não exibem links nem dados fictícios ao público.
            </p>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 text-xs font-medium border ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-950/50 border-rose-500/40 text-rose-300'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {SCALAR_FIELDS.map((meta) => {
          const Icon = meta.icon;
          const currentValue = info[meta.key];
          const isEditing = editingScalar === meta.key;

          return (
            <div
              key={meta.key}
              className="ps-surface rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <Icon className="w-4 h-4 text-[#E6C567] mt-1 shrink-0" />
                    <div>
                      <div className="text-sm font-semibold text-[#F4EFE6]">
                        {meta.label}
                      </div>
                      <div className="text-xs text-[#8D877D]">
                        {meta.description}
                      </div>
                    </div>
                  </div>
                </div>

                {isEditing ? (
                  <div className="space-y-2 pt-1">
                    {meta.multiline ? (
                      <textarea
                        rows={3}
                        value={scalarDraft}
                        onChange={(e) => setScalarDraft(e.target.value)}
                        className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
                      />
                    ) : (
                      <input
                        type={meta.inputMode === 'url' ? 'url' : 'text'}
                        inputMode={meta.inputMode}
                        value={scalarDraft}
                        onChange={(e) => setScalarDraft(e.target.value)}
                        className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
                      />
                    )}
                  </div>
                ) : currentValue ? (
                  <div className="rounded-xl bg-[#090B0F] border border-white/[0.06] px-3.5 py-2.5 text-sm text-[#E8DEC8] whitespace-pre-line break-words">
                    {currentValue}
                  </div>
                ) : (
                  <div className="rounded-xl bg-[#090B0F] border border-dashed border-white/[0.08] px-3.5 py-2.5 text-xs text-[#6E6A63] italic">
                    Não cadastrado
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/[0.06]">
                {isEditing ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingScalar(null);
                        setScalarDraft('');
                        setFeedback(null);
                      }}
                      className="ps-outline-button min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Cancelar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRequestScalarSave(meta)}
                      className="ps-gold-button min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Salvar</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleRequestScalarEdit(meta)}
                      className="ps-outline-button min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <Edit2 className="w-3.5 h-3.5 text-[#E6C567]" />
                      <span>Editar</span>
                    </button>
                    {currentValue && (
                      <button
                        type="button"
                        onClick={() =>
                          setPendingModal({
                            kind: 'delete-scalar',
                            field: meta.key,
                            label: meta.label,
                          })
                        }
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-medium border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Excluir</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {renderListSection(
        'otherSocials',
        'Outras redes sociais',
        'Redes adicionais oficiais além do Instagram (ex.: Facebook, TikTok, YouTube).',
        Share2,
        'Plataforma / Rede',
        'Perfil / @usuario (opcional)'
      )}

      {renderListSection(
        'links',
        'Links oficiais',
        'Site institucional, catálogo externo, página de contato ou outros links verdadeiros.',
        Link2,
        'Título do link',
        'Descrição curta (opcional)'
      )}

      <ConfirmModal
        open={Boolean(pendingModal)}
        onClose={() => {
          if (!busy) setPendingModal(null);
        }}
        onConfirm={() => void executeConfirmedAction()}
        title={modalCopy.title}
        description={modalCopy.description}
        confirmLabel={modalCopy.confirmLabel}
        danger={modalCopy.danger}
        busy={busy}
      />
    </div>
  );
}
