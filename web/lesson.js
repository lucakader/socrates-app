// Guided exercises accept short answers and run entirely in the browser.
const LESSON = {
  compass: {
    name: "Compass directions", level: 0, tasks: [
      ["On a map with north at the top, a footbridge is directly to the right of a pond.", "In which compass direction would you walk from the pond to the footbridge?", ["east", "e"], "Think of the four directions in clockwise order, starting at north.", "On this map, right points east."],
      ["You walk north from a bench to a fountain, then turn back along the same path.", "In which compass direction are you walking on the way back?", ["south", "s"], "Which direction is opposite north?", "Retracing a straight path reverses your direction. South is opposite north."]
    ]
  },
  scale: {
    name: "Map scale", level: 0, tasks: [
      ["A map key says that one square represents 100 metres. A straight path crosses three squares from edge to edge.", "How long is the path in metres?", ["300", "300 m", "300 metres", "300 meters"], "Each of the three squares adds the same distance.", "Three squares times 100 metres per square gives 300 metres."],
      ["On another map, one centimetre represents five kilometres. Two villages lie ten kilometres apart.", "How many centimetres apart will the villages be on the map?", ["2", "2 cm", "2 centimetres", "2 centimeters", "two"], "How many five-kilometre lengths fit into ten kilometres?", "Ten divided by five gives two centimetres on the map."]
    ]
  }
};
const LEVELS = ["New", "Familiar", "Can follow", "With help", "Independent", "Can teach"];
