export enum SessionAlertKind {
  LoggedOut = 'session_logged_out',
  Replaced = 'session_replaced',
  Down = 'connection_down',
  Recovered = 'connection_recovered',
}

export interface SessionAlert {
  kind: SessionAlertKind;
  message: string;
}

export interface Notifier {
  notify(alert: SessionAlert): Promise<void>;
}
