declare const brand: unique symbol;

export type Brand<T, B extends string> = T & { readonly [brand]: B };

export type MemberId = Brand<string, 'MemberId'>;

export type GroupId = Brand<string, 'GroupId'>;

export type DirectChatId = Brand<string, 'DirectChatId'>;

export type ChatId = GroupId | DirectChatId;

export type MessageId = Brand<string, 'MessageId'>;

export type LocalDate = Brand<string, 'LocalDate'>;

export type TimeZoneId = Brand<string, 'TimeZoneId'>;
