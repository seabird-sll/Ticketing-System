export const TICKET_CREATED = 'ticket.created';
export const TICKET_STATUS_CHANGED = 'ticket.status_changed';
export const TICKET_REOPENED = 'ticket.reopened';
export const TICKET_RESOLVED = 'ticket.resolved';

export interface TicketCreatedEvent {
  ticketId: string;
  createdById: string;
}

export interface TicketStatusChangedEvent {
  ticketId: string;
  fromStatus: string;
  toStatus: string;
  changedById: string;
}
