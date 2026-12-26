// Ada's story, told over the radio and on the tapes she left. Each line is short enough to read while swimming.
export const LINES = {
  call: ['…hello? This is Ada Reyes, on a loop.', 'If you can hear me, the island has you now, as it once had me.', 'I got home. I left two tapes so you can too.', 'The first is by the sunken rowboat. Look for a red blink.'],
  tape1: ['Tape one. My plane lost its way, just like yours.', 'Every compass on board swung to the west cliff.', 'Somebody put something up there.', 'My second tape is by the waterfall, away from the salt.'],
  tape2: ['Tape two. It was smugglers.', 'They hung a false light on the cliff to pull ships onto the reef.', 'The box under it blinds every compass for miles.', 'One of their own boats sank off the southeast reef. Its log holds the code.', 'It’s cold that deep. Eat something hot before you dive.'],
  log: ['The last page is still dry. A four-digit code, and a sketch of the west cliff.'],
  box: ['The red light dies. A white one takes its place.', '…is that a white light? Someone’s there!', 'This is Ada. The real one, on a boat, not far north of you.', 'Light a fire on the lookout and I’ll find you.'],
  stay: ['You’re staying? I wondered if you would.', 'Then here is my last secret. Off the southwest there’s a shelf, 28 metres down.', 'An old clam sits there with a pearl that shines like the moon.', 'I never had the lungs for it. Maybe you do.'],
  moon: ['You found it! Is it as bright as they said?', 'Keep it. The sea seems to like you.'],
};
export const WHO = { log: 'The smugglers’ log' };
// what the radio says when you sit down at it, by how far the story has come
export function call(g) {
  const d = g.done; if (d.moon) return ['moon', 'Nothing left to find but fish. Call me when you’ve met all three old ones.'];
  if (g.lit) return ['stay', 'The moon pearl lies off the southwest, 28 metres down. Bring a weight belt and something warm to eat.']; if (d.box) return ['box', 'I see your white light. Now light a fire on the lookout.'];
  if (d.log) return ['log', 'You have the code. The control box is on the west cliff, under the red light.']; if (d.tape2) return ['tape2', 'The smugglers’ boat lies off the southeast reef. Its log holds the code.']; if (d.tape1) return ['tape1', 'My second tape is by the waterfall.']; return ['call', 'My first tape is by the sunken rowboat. Look for a red blink.'];
}
