import React, { useMemo, useState } from 'react';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { usePanelStore } from '../store/usePanelStore';
import { NotificationCategory } from '../types/panel';
import { formatDateTime } from '../utils/formatters';
import { EmptyState } from '../components/ui/EmptyState';
import { ConfirmModal } from '../components/ui/ConfirmModal';

export function NotificacoesModule() {
  const {
    state,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
    setActiveModule,
  } = usePanelStore();

  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'unread' | NotificationCategory>('all');

  const filtered = useMemo(() => {
    return state.notifications.filter((n) => {
      if (filter === 'all') return true;
      if (filter === 'unread') return !n.read;
      return n.category === filter;
    });
  }, [state.notifications, filter]);

  const unreadCount = state.notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-6">
      <div className="ps-surface rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="inline-flex items-center p-1 rounded-xl bg-[#090B0F] border border-[#D4AF37]/16 self-start overflow-x-auto max-w-full">
          {(
            [
              { id: 'all', label: 'Todas' },
              { id: 'unread', label: `Não lidas (${unreadCount})` },
              { id: 'Pedidos', label: 'Pedidos' },
              { id: 'Estoque', label: 'Estoque' },
              { id: 'Atendimento', label: 'Atendimento' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                filter === item.id
                  ? 'bg-[#D4AF37] text-[#08090C] font-semibold'
                  : 'text-[#A8A296] hover:text-[#F4EFE6]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {state.notifications.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={markAllNotificationsRead}
              className="ps-outline-button inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium"
            >
              <CheckCheck className="w-3.5 h-3.5 text-[#E6C567]" />
              <span>Marcar todas como lidas</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium border border-rose-500/25 text-rose-400 hover:bg-rose-500/10"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Limpar histórico</span>
            </button>
          </div>
        )}
      </div>

      {state.notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="Nenhuma notificação no momento"
          description="Alertas reais de estoque mínimo, novos pedidos e chamados de atendimento aparecerão aqui automaticamente."
        />
      ) : filtered.length === 0 ? (
        <div className="ps-surface rounded-2xl p-10 text-center text-sm text-[#A8A296]">
          Nenhuma notificação corresponde ao filtro selecionado.
        </div>
      ) : (
        <div className="ps-surface rounded-2xl divide-y divide-white/[0.05]">
          {filtered.map((notif) => (
            <div
              key={notif.id}
              className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                notif.read ? 'opacity-75' : 'bg-[#D4AF37]/[0.03]'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#E6C567] font-medium">
                    {notif.category}
                  </span>
                  <span aria-hidden="true" className="text-[#6E6A63]">
                    ·
                  </span>
                  <span className="font-mono text-[#8D877D] tabular-nums">
                    {formatDateTime(notif.createdAt)}
                  </span>
                  {!notif.read && (
                    <>
                      <span aria-hidden="true" className="text-[#6E6A63]">
                        ·
                      </span>
                      <span className="text-[#F3D578] font-semibold">Nova</span>
                    </>
                  )}
                </div>
                <h3 className="text-sm font-semibold text-[#F4EFE6]">
                  {notif.title}
                </h3>
                <p className="text-xs text-[#A8A296] leading-relaxed">
                  {notif.description}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    markNotificationRead(notif.id);
                    setActiveModule(notif.targetModule);
                  }}
                  className="ps-outline-button px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap"
                >
                  Abrir módulo
                </button>
                {!notif.read && (
                  <button
                    type="button"
                    onClick={() => markNotificationRead(notif.id)}
                    className="px-3 py-2 rounded-xl text-xs text-[#A8A296] hover:text-[#F4EFE6]"
                  >
                    Marcar lida
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          clearNotifications();
          setConfirmClearOpen(false);
        }}
        title="Limpar Histórico de Notificações"
        description="Deseja remover todas as notificações do histórico administrativo?"
        confirmLabel="Limpar Histórico"
        danger
      />
    </div>
  );
}
