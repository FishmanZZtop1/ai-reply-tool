// One entry per searchable task. Examples are editorial, never presented as live completions.
export const X_PATH = '/use-cases/how-to-manage-x-replies-with-ai/'

export const pages = [
    {
        path: '/ai-email-reply-generator/',
        heading: 'AI Email Reply Generator',
        description: 'Paste an email, choose a tone and draft a reply. Compare professional, friendly and direct answers to the same request for a revised deadline.',
        scene: 'Work Email',
        exampleTitle: 'One client email, three ways to answer',
        message: 'Hi Alex, could you send the revised proposal by noon tomorrow? We need time to check the numbers before our 3 pm meeting. Thanks, Jo',
        note: 'The new totals will be ready at 1 pm. Offer the draft without the totals by noon.',
        replies: [
            ['Professional', 'Hi Jo, I can send the draft by noon and the verified totals by 1 pm. Would that give you enough time to review both before the meeting? Best, Alex'],
            ['Friendly', 'Hi Jo, happy to help! I can get the draft to you by noon and follow up with the checked numbers at 1 pm. Would that work for your team?'],
            ['Direct', 'Hi Jo, I can send the draft by noon. The verified totals will follow at 1 pm. Does that work for your 3 pm meeting?'],
        ],
        tip: 'All three versions keep the same deadline. In the generator, try one style at a time. Choosing three variations gives you alternatives in the selected style.',
        faq: [
            ['How do I reply to this email professionally?', 'Choose Work Email and Professional. Put the part you can commit to in Additional notes, then answer the request before explaining any delay.'],
            ['Can I use the email reply generator for free?', 'New accounts get 500 credits once. Each generation costs 100 credits, including requests for three or five versions. Reading the examples is free.'],
        ],
    },
    {
        path: '/ai-text-reply-generator/',
        heading: 'AI Text Reply Generator',
        description: 'Draft a short answer to a text, WhatsApp message or DM. Compare five replies to a change of plans and adjust the tone for the person who wrote to you.',
        scene: 'Social Chat',
        exampleTitle: 'Five replies to a last-minute change of plans',
        message: 'Running late. Could we meet at the café at 7 instead of 6?',
        note: '7 works for me. I need to leave by 8.',
        replies: [
            ['Keep it short', '7 works! I’ll need to head out at 8.'],
            ['Reassure a friend', 'No rush, see you at 7. We’ll still have an hour before I need to go.'],
            ['Confirm the place', 'Yep, same café at 7? I’m free until 8.'],
            ['For a date', 'I’d still love to see you. Let’s do 7 for a quick coffee before I leave at 8.'],
            ['Offer another day', 'I can do 7 to 8 tonight, or we could pick another evening if you’d like more time.'],
        ],
        tip: 'For an SMS, put the time first. In a WhatsApp group, name the person you’re meeting. For a private message, choose how much of your schedule to share.',
        faq: [
            ['How can I reply to this text without sounding cold?', 'Start with a small acknowledgment, then give a clear answer. “Thanks for letting me know. I can still make 7” keeps the plan clear.'],
            ['Is there a free text reply generator?', 'Sign in with a new account for five generations from 500 starting credits. Choose 5 under Variations for up to five drafts in one 100-credit generation.'],
        ],
    },
    {
        path: '/templates/email-replies/',
        heading: 'Email Reply Templates',
        description: 'Answer a customer, follow up on an attachment or decline a request. Adapt these email reply templates with a name, a next step and an honest deadline.',
        exampleTitle: 'Customer and work email replies',
        tip: 'Replace the brackets before sending. Keep the subject line when the topic is unchanged. Check the recipient list before replying to everyone.',
        replies: [
            ['A customer reports a missing order', 'Hi [name], I’m sorry your order hasn’t arrived. Could you send the order number through [private support channel]? I’ll check the tracking and update you by [time].'],
            ['An attachment is missing', 'Hi [name], I received your note, but the [file] attachment didn’t come through. Could you resend it or share a link with view access? Thanks, [your name]'],
            ['A deadline is too tight', 'Hi [name], I can finish [part] by [date]. For the full request, the earliest I can commit to is [later date]. Which would help you more?'],
        ],
        faq: [
            ['What is the typical format for a reply email?', 'Greet the person, answer the question, name the next action and sign off. In an ongoing exchange, a short confirmation may be enough.'],
            ['What is a good automatic reply for email?', 'State when you’ll return and where urgent requests can go. Set the auto-reply in your email app. AI Reply Tool only drafts the wording.'],
        ],
    },
    {
        path: '/templates/sms-replies/',
        heading: 'SMS Reply Templates',
        description: 'Find short text replies for confirming an appointment, handling a missed call or politely declining an invitation. Keep the key detail in one message.',
        exampleTitle: 'Short texts that stand on their own',
        tip: 'SMS replies can arrive long after the first message. Repeat the date or location when a bare “yes” could refer to more than one plan.',
        replies: [
            ['Confirm an appointment', 'Yes, I’ll be at [location] on [day] at [time]. Thanks for the reminder.'],
            ['Return a missed call', 'I saw your call. I’m free after [time]. Would you like me to call then or can we handle it by text?'],
            ['Decline without a long explanation', 'Thanks for inviting me! I can’t make [event] on [day], but I’d love to catch up next week.'],
        ],
        faq: [
            ['Can you give me an example of an SMS reply?', '“Yes, Tuesday at 10 works. I’ll meet you by reception.” It confirms a time and place without making the other person scroll back.'],
            ['How do I create a custom text reply?', 'Start with the answer you want to give. Add one detail the recipient needs, remove the brackets and paste the result into your messaging app.'],
        ],
    },
    {
        path: '/templates/whatsapp-replies/',
        heading: 'WhatsApp Reply Templates',
        description: 'Use a WhatsApp quick reply for a group decision, a voice note or a customer question. See which details belong in the group and which to keep private.',
        exampleTitle: 'Reply in a group or a private chat',
        tip: 'In a busy WhatsApp thread, reply to the specific message you mean. Move phone numbers, street addresses and payment details out of the group.',
        replies: [
            ['Coordinate a group pickup', 'I’ll pick up [item] at [time]. Can someone else bring [second item]? Please reply here so we don’t double up.'],
            ['Acknowledge a voice note', 'I’m somewhere noisy and can’t listen yet. I’ll get back to you after [time]. If it’s urgent, could you text the main point?'],
            ['Answer a product inquiry', 'Thanks for asking about [item]. I’ll check [size or color] and confirm availability by [time]. Is pickup or delivery better for you?'],
        ],
        faq: [
            ['What’s a good reply for WhatsApp?', 'Match the pace of the chat. In a group, say what you’ll do and ask for one volunteer. In a direct chat, a short acknowledgment may be all you need.'],
            ['How do I use these WhatsApp quick replies?', 'Copy the wording, personalize it and send it yourself. These examples are for individual conversations. They are not preapproved business campaign templates.'],
        ],
    },
    {
        path: X_PATH,
        heading: 'X (Twitter) Reply Templates',
        description: 'Manage replies on X with examples for public feedback, corrections and feature requests. Learn what to paste into AI Reply Tool and what to keep private.',
        exampleTitle: 'Manage public replies on X with AI',
        tip: 'Paste the post and the relevant reply into the web generator. Add your position in the notes. Check facts against the original thread before posting. X is not a supported extension site.',
        replies: [
            ['A reader spots a mistake', 'Good catch, [name]. I wrote [old detail] when I meant [correction]. Here’s the source for the updated figure: [link].'],
            ['Someone asks for a release date', 'What would [feature] help you do? We don’t have a release date to share yet, but that context would help us prioritize.'],
            ['A public support request', 'Sorry you hit that issue. Please use [support channel] and mention [error message]. Keep your email and account details out of the public thread.'],
        ],
        faq: [
            ['Can I use these Twitter reply templates for free?', 'Yes. Adapt any example on this page without signing in. Generating a new reply with AI uses your account credits.'],
            ['How do I use a Twitter reply generator for a long thread?', 'Include the original claim, the comment you’re answering and any correction that came later. Paste only relevant text and review the draft yourself.'],
        ],
    },
    {
        path: '/guides/how-to-reply-to-an-email-professionally/',
        heading: 'How to Reply to an Email Professionally',
        description: 'Work through an email with two requests. Learn how to answer both, flag a missing detail and give a deadline without making a promise you can’t keep.',
        exampleTitle: 'Answer both parts of the request',
        message: 'Could you approve the quote today and confirm whether Friday delivery is included?',
        tip: 'Read the two questions separately. You can approve the quote now, but you need the carrier to verify delivery. Give each question its own answer and say when you’ll follow up.',
        replies: [
            ['Open with the decision', 'Hi Morgan, I’ve approved the quote for the amount we discussed.'],
            ['Separate what still needs checking', 'I’m checking whether Friday delivery is included. I’ll confirm the shipping cost by 4 pm today.'],
            ['Close with a clear next step', 'Please hold the booking until I confirm the delivery terms. Thanks, Casey'],
        ],
        faq: [
            ['How do I reply professionally if I need more time?', 'Acknowledge the request now and give a time for your next update. A progress update is a smaller commitment than a finished deliverable.'],
            ['How do I start a professional reply email?', 'Use the name from the sender’s signature, then lead with the answer. If the message reports a problem, acknowledge the impact first.'],
        ],
    },
    {
        path: '/guides/how-to-reply-to-a-comment/',
        heading: 'How to Reply to a Comment',
        description: 'Decide what to say in public, when to ask a follow-up question and when to move a comment to a private support channel. See three worked replies.',
        exampleTitle: 'Choose what belongs in the public thread',
        message: 'I tried your instructions twice and I still can’t get the export to work.',
        tip: 'Use the Reply action under the specific comment so readers can follow the exchange. Address what the person tried. Share a public fix only if you can verify it.',
        replies: [
            ['When the cause is unclear', 'Thanks for trying both steps. Does the export stop before the download starts, or does the file fail to open?'],
            ['When you need private details', 'I’m sorry this is still happening. Please send the error screenshot through our support form with your personal details covered.'],
            ['After the fix is confirmed', 'We fixed the export issue this morning. Please refresh the page and try again. Thanks for helping us track it down.'],
        ],
        faq: [
            ['How do I reply to a negative comment?', 'Name the specific frustration without arguing about intent. Ask one useful question and avoid requesting account details in public.'],
            ['How do I reply to a comment with a thank-you?', 'Mention what helped you. “Thanks for pointing out the missing step. I’ve added it above” gives other readers a reason to revisit the post.'],
        ],
    },
]

export function pageForPath(pathname) {
    const path = pathname.replace(/\/(?:index\.html)?$/, '') + '/'
    return pages.find(page => page.path === path)
}

export function pageMetadata(page) {
    const title = page.heading + ' | AI Reply Tool'
    return {
        title, description: page.description, ogTitle: title, ogDescription: page.description,
        url: 'https://aireplytool.com' + page.path, image: 'https://aireplytool.com/icon.png',
    }
}
