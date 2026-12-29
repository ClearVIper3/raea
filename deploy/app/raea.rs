//! `raea` in every shell Windows has, for the agents that work in it. A .cmd would have cmd read what it's given once
//! more, and run some of it.
use std::{env, process};

fn main() {
    let sdk = env::current_exe().ok().and_then(|at| Some(at.parent()?.parent()?.to_path_buf())).expect("raea's folder");
    let went = process::Command::new(sdk.join("../bin/bun.exe")).arg(sdk.join("cli.mjs")).args(env::args_os().skip(1)).status();
    process::exit(went.ok().and_then(|is| is.code()).unwrap_or(1));
}
