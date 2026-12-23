# Hangar kit SDK

A **kit** adds to [Hangar](https://hangarai.dev) what one project needs: tabs, skills and tools for its agents, in a folder with a `hangar-kit.json`.
A **native tab** is Rust compiled to WebAssembly: it describes its page as widgets, and Hangar draws them itself, in your theme.
It reaches only what its manifest asks for and you granted. This repository is the SDK to write one.

The documentation is at **<https://hangarai.dev/docs/>**, in English and in French:

- [A native tab in Rust](https://hangarai.dev/docs/guides/native-tabs/), step by step.
- Reference: the [Rust SDK](https://hangarai.dev/docs/reference/rust-sdk/), every [widget](https://hangarai.dev/docs/reference/widgets/), the [calls and events of a tab](https://hangarai.dev/docs/reference/tab-api/), the [manifest](https://hangarai.dev/docs/reference/manifest/), the [limits](https://hangarai.dev/docs/reference/limits/).
- [Permissions](https://hangarai.dev/docs/guides/permissions/): what a kit asks for, and what the person sees.
- [Recipes](https://hangarai.dev/docs/recipes/) to start from, and [publishing a kit](https://hangarai.dev/docs/guides/publish/).
- An agent writes your kit? Give it [the rules and the prompt](https://hangarai.dev/docs/with-an-agent/), or the whole documentation in one file: [`llms-full.txt`](https://hangarai.dev/docs/llms-full.txt).

## A tab in Rust, from nothing to seen in Hangar

You need Hangar 2.0 or later and [rustup](https://rustup.rs). Make a folder with these four files.

```text
hello-kit/
  hangar-kit.json
  Cargo.toml
  rust-toolchain.toml
  src/lib.rs
```

`hangar-kit.json` says what the kit is, and what its tab may do:

```json
{
  "schema": 2,
  "id": "hello-kit",
  "name": "Hello kit",
  "version": "0.1.0",
  "description": "A tab listing the workspace's panes.",
  "hangar": ">=2.0.0",
  "tabs": [
    {
      "id": "hello",
      "title": "Hello",
      "entry": "tabs/hello.wasm",
      "permissions": ["panes.read"]
    }
  ]
}
```

`Cargo.toml`:

```toml
[package]
name = "hello-tab"
version = "0.1.0"
edition = "2024"

# The cdylib is the module Hangar loads; the rlib is for `cargo test`.
[lib]
crate-type = ["cdylib", "rlib"]

[dependencies]
hangar-kit-sdk = { git = "https://github.com/hangar-ai/kit-sdk", tag = "v1.0.0" }

[dev-dependencies]
serde_json = "1"

# A small module opens sooner.
[profile.release]
opt-level = "s"
lto = true
strip = true
```

`rust-toolchain.toml` pins the compiler and adds the WebAssembly target:

```toml
[toolchain]
channel = "1.99.1"
profile = "minimal"
targets = ["wasm32-unknown-unknown"]
```

`src/lib.rs` is the tab. It has a state, `update` answers messages, `view` draws the state, and a call to Hangar comes back later as a message:

```rust
use hangar_kit_sdk::prelude::*;

pub struct Hello {
    panes: Option<Result<Vec<api::Pane>, KitError>>,
}

#[derive(Clone)]
pub enum Message {
    Refresh,
    Panes(Result<Vec<api::Pane>, KitError>),
}

impl Kit for Hello {
    type Message = Message;

    fn init(_start: &Start, cx: &mut Context<Message>) -> Self {
        cx.call(api::PanesList {}, Message::Panes);
        Hello { panes: None }
    }

    fn update(&mut self, message: Message, cx: &mut Context<Message>) {
        match message {
            Message::Refresh => cx.call(api::PanesList {}, Message::Panes),
            Message::Panes(panes) => self.panes = Some(panes),
        }
    }

    fn view(&self) -> Element<Message> {
        // Every state is drawn: a refusal is an ordinary one, never a panic.
        let body: Element<Message> = match &self.panes {
            None => loading("Reading the panes…").into(),
            Some(Err(error)) if error.is(KitError::DENIED) => {
                denied("This tab may not list the panes").into()
            }
            Some(Err(error)) => failed(error.message.clone()).into(),
            Some(Ok(panes)) if panes.is_empty() => empty("No pane yet").into(),
            Some(Ok(panes)) => {
                column(panes.iter().map(|pane| text(pane.name.clone()).into())).into()
            }
        };
        let refresh = button("Refresh").on_press(Message::Refresh);
        page![header("Hello").action(refresh), body].into()
    }

    fn subscriptions(&self) -> Subscriptions<Message> {
        Subscriptions::none().panes_changed(Message::Refresh)
    }
}

export_kit!(Hello);

#[cfg(test)]
mod tests {
    use hangar_kit_sdk::testing::{self, Harness, StartExt};
    use serde_json::json;

    use super::*;

    #[test]
    fn it_lists_the_panes() {
        let mut tab = Harness::<Hello>::new(testing::start().grant(["panes.read"]));
        let pane = json!({ "name": "Ava", "agent": "claude", "role": null, "state": "idle", "canSend": true });
        tab.reply_to("panes.list", Ok(json!([pane])));
        assert!(tab.shows("Ava"));
    }
}
```

Test it, build it, and put the module where the manifest says:

```sh
cargo test
cargo build --release --target wasm32-unknown-unknown
mkdir -p tabs
cp target/wasm32-unknown-unknown/release/hello_tab.wasm tabs/hello.wasm
```

See it in Hangar:

1. Open **Settings › Kits**, choose **Add from a folder**, and pick `hello-kit`. The folder is linked, not copied.
2. Enable the kit on your workspace, and accept what it asks for.
3. Open the tab from the **Kits** menu, or with **Open the kit tab Hello** in the command palette.

After a change, build again and reload the tab from its bar.

**Commit the module with its source.** Hangar runs the `.wasm` a kit ships and never builds one. A module keeps the paths of the files its panic messages come from, which can hold your user name: before you publish, build it with a script that rewrites them, such as `scripts/build-native.sh` of [kit-template](https://github.com/hangar-ai/kit-template). The template is also the quickest way to start a kit you mean to publish.

For a bigger tab (a form, a table, a note kept in the kit's data folder, English and French), read [`examples/kits/hello-native`](examples/kits/hello-native/tab/src/lib.rs). `examples/kits/hello-native/build.sh` builds it, and the folder can then be added to Hangar as above.

## Extensions

A kit can also be an **extension** (`"schema": 3`): a Node.js program that runs beside Hangar V4, the preview interface, and can register commands, replace native actions and views, and add tools for agents. It runs with all the rights of the person running Hangar, with no sandbox, so Hangar asks them to trust it first. Its types are in [`extensions/index.d.ts`](extensions/index.d.ts), and [`examples/kits/workspace-pulse`](examples/kits/workspace-pulse) is a working one: add its folder in **Kits** and choose **Trust and enable**. The [quickstart](https://hangarai.dev/docs/quickstart/) writes one from nothing; the reference has the whole [API](https://hangarai.dev/docs/reference/api/) and its [events](https://hangarai.dev/docs/reference/events/).

## Versions

The SDK has its own version, which is not Hangar's. A tag `v<version>` of this repository names it.

| SDK     | Hangar it needs |
| ------- | --------------- |
| `1.0.0` | 2.0.0 or later  |

**What a kit pins.** A tag, `tag = "v1.0.0"`, never a branch, with `Cargo.lock` committed. A tag is never moved or deleted. A kit moves to another when its author chooses: change the tag, build the module again, commit both, and release a new version of the kit.

**A kit built with an older SDK keeps working.** Hangar runs the module a kit ships and never rebuilds it. What a module and Hangar say to each other is versioned by the ABI (`hangar_kit_ui::abi::ABI_VERSION`), and fields added since are ignored by the older side.

**What the number says.**

- **Major** changes when the ABI does, or when a kit's source would stop building. A new ABI is added beside the older ones: Hangar goes on opening the modules that speak them.
- **Minor** adds something a kit can use: a widget, a field, a method, an event. A kit that uses it sets `"hangar"` in its manifest to the version the table above gives, so that an older Hangar says it needs a newer one. Without that, an older Hangar ignores a field or an icon it does not know and draws a line in place of an unknown widget, but it cannot read a new value of an existing choice, a tone or a button kind, and the tab fails there.
- **Patch** fixes the SDK itself.

**When a tag is made.** When the crates change, once a released Hangar reads everything in them: a tag never asks for a Hangar nobody can install yet.

## What is here

```text
crates/hangar-kit-sdk/   the kit's side: Kit, export_kit!, the widgets' builders, a test harness
crates/hangar-kit-ui/    the data: widgets, events, the ABI and the host API (serde only)
extensions/index.d.ts    the types of the extension API
examples/kits/           a native tab in Rust, and an extension
```

This repository is written from Hangar's own source at each version: open an issue rather than a pull request.

## Licence

[MIT](LICENSE).
