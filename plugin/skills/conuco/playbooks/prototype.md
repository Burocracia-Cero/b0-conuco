# Prototype

You own a decision, not the code. All of this gets thrown away.

1. Write the question it must answer. No question, no prototype.
2. Choose the shape:
   - **Does this logic hold?** One HTML file that opens with a double click. The rules in one pure function or state machine; around it, a button for each action, the whole state always visible, and a few guided cases, also one that should be impossible. Words of the business, so anybody can try it.
   - **How should it look?** Three versions with a different structure, not another color, inside the real page with real data, behind `?variant=`. Include one the user did not ask for. Use the colors, type and components the app has. If there is no app yet, choose one clear direction for this product and its people, and say it in a line.
   - **Will it work?** The lightest script in a scratch folder.
3. No tests, no polish, nothing saved to a real database. One command to start it. The word `prototype` in its name.
4. Look at it yourself: screenshots, timings, output.
5. **If it can be measured, decide and go on.** If it is taste, show it with your pick. If the user is not here, take your pick and write it as assumed.
6. Put the answer in the spec or ticket. Commit the prototype on its own branch, never on main.

Then build the real one from zero, with the playbook you came from. The pure logic can move over; the rest cannot.
