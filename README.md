# Socrates

Socrates is a pixel-art study room. Choose a subject, practise one question at a time, and return to your saved conversation and skill map.

**[Try the study room](https://lucakader.github.io/socrates-app/)**

![Pixel-art courtyard of the School of Athens.](web/assets/academy.webp)

## Study a topic

Your shelf starts empty. Choose Reading a map, Everyday geometry, or The water cycle, or create a topic of your own. Open a topic and select **Connect model** to authorize your OpenRouter account. The default is `openai/gpt-4.1-mini`. You can choose another OpenRouter model that supports strict structured outputs. Click **Start diagnostic** or send your own opening message.

Each turn sends the bundled Socratic Tutor instructions, the topic and skill map, a compact learning summary, up to 18 recent messages, and your latest input directly to your selected model through OpenRouter. OpenRouter bills your account. The app keeps its copy of the conversation, skill map, and draft in this browser. The model credential is scoped to the tab and can be disconnected in Model settings.

Socrates uses a short diagnostic, targeted questions, and spaced review. Skill bars use evidence from separate answers and unprompted recall. For a custom topic, you can name the subskills or ask the tutor to suggest them. Existing practice conversations provide starting context when you send your first model-led turn.

The original scripted lessons still work without a model account. Select **Connect model → Try offline practice** to use them.

## Run locally

Build the static files with Node.js 20+ and start a local server.

```sh
node scripts/build.mjs
python3 -m http.server 4176 --bind 127.0.0.1 --directory dist
```

Open [the local study room](http://127.0.0.1:4176/). Run `node --test` to check the tutor logic and provider handling.

## Contribute a guided lesson

The Everyday geometry entry in [web/topics.js](web/topics.js) shows how to define a topic, its subskills, and its exercises. Write two questions that test the same skill in different situations. Give each question a short answer the browser can check, a hint, and an explanation. Add the lesson to the catalog and it appears on the shelf. Try answering both questions, leaving the topic, and reopening it to check the saved progress.

[Pick up the first lesson request](https://github.com/lucakader/socrates-app/issues/2) · [Skill map schema](web/skill-map.schema.json)

## Use the original tutor skill

Socrates is an independent project inspired by Jane Street’s [Socratic Tutor](https://github.com/janestreet/agent_skills/tree/master/socratic-tutor). The study room loads the bundled skill on every model-led session. To use the same tutor in another chatbot, paste the [skill instructions](skills/socratic-tutor/SKILL.md) into a chatbot and ask it to teach you. Ask for `show progress` to see your skill map or `save state` to take the session with you.

## License

The app is available under the [MIT License](LICENSE). Jane Street’s bundled skill carries its [original MIT license and copyright notice](skills/socratic-tutor/LICENSE.md). The pixel portrait and courtyard illustration were generated for Socrates.
