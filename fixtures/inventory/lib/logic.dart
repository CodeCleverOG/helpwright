/// Code with no text and no dialog. The index keeps these
/// declarations; none of them is a fact.

/// A plain class whose method calls another app function.
class Store {
  void save() => record();
}

void record() {}

/// Passes a function on without calling it.
void schedule(void Function() action) {
  action();
}

/// A tear-off of a top-level function.
void later() {
  schedule(record);
}

/// A tear-off of an instance method.
void wire(Store store) {
  schedule(store.save);
}

/// Nobody calls this.
void neverCalled() {}

class Note {
  void title() {}
}

class LongNote extends Note {
  @override
  void title() {}
}
