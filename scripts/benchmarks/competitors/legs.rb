#!/usr/bin/env ruby
# frozen_string_literal: true

# Throughput leg for the competitor benchmark: the Interscript column.
# Runs the gem's default engine (the native engine) on each group's text.
#
# The orchestrator invokes this as:
#   ruby legs.rb <jobs.json>
# with the gem installed (`gem install interscript`) — or a checkout on
# the load path (`RUBYOPT=-I<checkout>/lib`).
#
# jobs.json: [{ "id", "map", "sampleMap", "text": "<path>", "samples": [...] }]
# prints one JSON object on stdout: version, then per group the measured
# chars/sec (median of 3 passes over the same text), the routing flag
# (`native?`) and the map's output for each sample string.

require "interscript"
require "json"

RUNS = 3

jobs = JSON.parse(File.read(ARGV[0]))
out = { "version" => Interscript::VERSION, "ruby" => RUBY_VERSION, "groups" => {} }

jobs.each do |job|
  text = File.read(job["text"])
  map = job["map"]

  # warm-up: load the map, settle the engine before the timed passes
  Interscript.transliterate(map, text[0, 2000])
  native = Interscript.load(map).native?

  times = RUNS.times.map do
    t0 = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    Interscript.transliterate(map, text)
    Process.clock_gettime(Process::CLOCK_MONOTONIC) - t0
  end
  median = times.sort[RUNS / 2]

  out["groups"][job["id"]] = {
    "map" => map,
    "native" => native,
    "charsPerSec" => (text.length / median).round,
    "medianMs" => (median * 1000).round(1),
    "samples" => job["samples"].map { |s| Interscript.transliterate(job["sampleMap"] || map, s) },
  }
end

puts JSON.generate(out)
