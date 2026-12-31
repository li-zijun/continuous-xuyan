"""Trusted host for a single isolated CPython/WASI evaluation."""

import sys
from pathlib import Path

import wasmtime as w


def main():
    root = Path(__file__).resolve().parents[1] / "bin/python-wasi"
    config = w.Config()
    config.cranelift_opt_level = "none"
    if sys.platform == "darwin":
        config.macos_use_mach_ports = False
    engine = w.Engine(config)
    module = w.Module.from_file(engine, str(root / "python.wasm"))
    linker = w.Linker(engine)
    linker.define_wasi()
    io = w.WasiConfig()
    io.argv = ["python", "-B", "-S", "score.py", sys.argv[1]]
    io.env = [("PYTHONHOME", "/runtime"), ("PYTHONHASHSEED", "0"), ("PYTHONUTF8", "1")]
    io.preopen_dir(str(root / "lib"), "/runtime/lib", False)
    io.preopen_dir(str(Path.cwd()), ".", False)
    io.inherit_stdout()
    io.inherit_stderr()
    store = w.Store(engine)
    store.set_limits(memory_size=256 * 1024 * 1024)
    store.set_wasi(io)
    instance = linker.instantiate(store, module)
    try:
        instance.exports(store)["_start"](store)
    except w.ExitTrap as err:
        sys.exit(err.code)


if __name__ == "__main__":
    main()
