# PlayNear assessment recording

Before recording, apply all migrations and run `supabase/reset_demo.sql`. Configure Supabase plus one LLM provider, start `npm run dev`, and keep the recording concise.

1. Show `/` and summarize: organizers fill booked-game spots with nearby opted-in players. Point out that the classic UI remains available.
2. Open `/whatsapp` in a second tab as **Aman**. In the first tab select **Try WhatsApp-style demo**, switch to **Kavya**, and show the fictional ABC Sports business conversation.
3. Send: “Need 2 football players at Pulse Arena Koramangala tomorrow at 7pm within 5km”.
4. Show the extracted conversation draft. Point out that nothing is created yet and consent was not inferred. Select **Share after they join**.
5. Review Football, Pulse Arena, Koramangala, tomorrow 7 PM, 2 spots, and 5 km, then select **Create game**.
6. Show the in-chat confirmation: **2 players notified**, then switch to Aman's already-open tab and show the new invitation, unread count, and in-app notice arriving without a reload. Briefly note that Riya is the wrong sport and Neha is outside 5 km.
7. Accept in that same ABC Sports thread with **Yes, join**. Show the outgoing reply bubble followed by the full organizer contact revealed only after the successful join.
8. Switch to **Kavya** and follow **View organizer dashboard**: Aman joined, 1/2, one spot remaining.
9. Return to `/whatsapp`, switch to **Rohit**, and accept. Then show Kavya's dashboard at `FULL`, 2/2, zero remaining.
10. Briefly start **Guide me step by step** and show every selection becoming an outgoing message before the next prompt. Scroll the long conversation, then refresh the unfinished draft to demonstrate safe transcript restoration.
11. Refresh the completed player/dashboard views to show database persistence.
12. Close with the README architecture diagram and explain that the UI is simulated while PostgreSQL row locking makes the final spot safe under concurrent accepts.

If no LLM key is available, demonstrate the controlled AI fallback and finish the same ABC Sports conversation with guided quick replies. State clearly that provider-live extraction was not configured; do not imply it ran.
