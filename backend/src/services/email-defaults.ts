export interface TemplateDef { key: string; name: string; description: string; placeholders: string[]; subject: string; body: string }
export const EMAIL_DEFAULTS: TemplateDef[] = [
  { key: 'payment_approved_member', name: 'Payment approved: member', description: 'Sent to a member when their membership, Club Entertainment or wallet top-up payment is approved.',
    placeholders: ['name', 'amount', 'purpose', 'transactionId', 'details'],
    subject: 'Your payment is approved: {{purpose}}',
    body: 'Hi {{name}},\n\nGood news! Your payment of Rs. {{amount}} for {{purpose}} has been approved.\n{{details}}\nTransaction ID: {{transactionId}}\n\nThank you for being part of The Academic Club.\nQuestions? Email {{contactEmail}} or WhatsApp {{whatsapp}}.' },
  { key: 'payment_rejected', name: 'Payment rejected', description: 'Sent to a member or academy when a payment could not be verified.',
    placeholders: ['name', 'amount', 'purpose', 'reason'],
    subject: 'We could not verify your payment',
    body: 'Hi {{name}},\n\nWe could not verify your payment of Rs. {{amount}} for {{purpose}}.\nReason: {{reason}}\n\nPlease pay again with the correct details, or contact us at {{contactEmail}} / WhatsApp {{whatsapp}}.' },
  { key: 'entertainment_member', name: 'Club Entertainment booking confirmed: member', description: 'Sent to a member when a Club Entertainment booking is confirmed (free, or after the payment is approved).',
    placeholders: ['name', 'title', 'eventDate', 'venue', 'qty', 'amount', 'bookingNo'],
    subject: 'Booking confirmed: {{title}}',
    body: 'Hi {{name}},\n\nYour Club Entertainment booking is confirmed.\n\nEvent: {{title}}\nDate: {{eventDate}}\nVenue: {{venue}}\nTickets: {{qty}}\nAmount paid: Rs. {{amount}}\nBooking no: {{bookingNo}}\n\nShow this booking number at the entry. Enjoy!' },
];
